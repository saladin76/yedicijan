import { prisma } from "@/lib/prisma";
import { track as vercelTrack } from "@vercel/analytics/server";
import { loadContext, loadContextForDonation, mergeText, type TemplateContext } from "@/lib/templates/variables";
import { renderEmailHtml, renderEmailSubject } from "@/lib/templates/render";
import { writeAuditLog } from "@/lib/audit-log";
import { triggerEventLabelAr } from "@/lib/dashboard/audit-log-display";
import { pickLocale, resolveEmailVariant, resolveWhatsappBody } from "@/lib/templates/locale-resolver";
import type { TReaderDocument } from "@usewaypoint/email-builder";
import { notifyDonationEvent } from "@/lib/telegram/notify";
import { sendDonationServerConversions } from "@/lib/tracking/donation-conversion-server";
import { upsertProfileForUser } from "@/lib/communication/donor-communication-profile-service";
import { sendAutomaticEmailMessage, sendAutomaticWhatsappMessage, resolveMetaTemplateMapping, type AutomaticOutcome } from "@/lib/communication/automatic-message-dispatcher";
import { listSenders } from "@/lib/communication/sender-service";
import { localizeDonationFailureLinks } from "@/lib/templates/localize-donation-failure-link";
import { loadSenderRoutingSnapshot, resolveSenderFromSnapshot, type SenderResolution, type SenderRoutingSnapshot } from "@/lib/communication/sender-resolution";
import { getActiveCommunicationRuntimeBundle } from "@/lib/communication/runtime-config";
import type { CommunicationPurposeId } from "@/lib/communication/communication-runtime-types";
import type { SupportedLocale } from "@/lib/locales";

export type MessageTriggerEvent = "DONATION_PAID" | "DONATION_FAILED" | "FIRST_DONATION" | "USER_REGISTERED" | "SUBSCRIPTION_CREATED" | "SUBSCRIPTION_PAYMENT" | "SUBSCRIPTION_CANCELLED" | "DONATION_LAPSED";
export interface EventDispatchInput { userId?: string; donationId?: string }
interface DispatchResult { triggers: number; emailsSent: number; whatsappSent: number; errors: number }

/** Resolved sender identities shared by every send in one dispatch/batch run. */
export interface TriggerSendConfig {
  emailIdentity: string | null;
  whatsappSender: { id: string | null; phoneNumberId: string | null } | null;
  /**
   * Minber al-Aqsa's sender-routing snapshots, read once per run. Only the ported delivery-retry service
   * routes through these (resolveTriggerSender); Yedicihan's own trigger sends still use the two fields above.
   */
  email?: SenderRoutingSnapshot | null;
  whatsapp?: SenderRoutingSnapshot | null;
}

/** The per-recipient sender decision (Minber al-Aqsa): the recipient's locale and the message's purpose. */
export function resolveTriggerSender(
  config: TriggerSendConfig,
  channel: "EMAIL" | "WHATSAPP",
  request: { locale?: string | null; country?: string | null; purpose?: CommunicationPurposeId },
): SenderResolution {
  const snapshot = channel === "EMAIL" ? config.email : config.whatsapp;
  if (!snapshot) return { ok: false, reason: "NO_SENDER_AVAILABLE" };
  return resolveSenderFromSnapshot(snapshot, {
    locale: request.locale ?? null,
    country: request.country ?? null,
    purpose: request.purpose ?? "TRANSACTIONAL",
    template: channel === "WHATSAPP",
  });
}

/**
 * Resolve the email/WhatsApp sender identities once. Batch senders (the DONATION_LAPSED cron)
 * resolve this a single time and reuse it across hundreds of recipients.
 */
export async function resolveTriggerSendConfig(): Promise<TriggerSendConfig> {
  const [senders, runtime, email, whatsapp] = await Promise.all([
    listSenders().catch(() => []),
    getActiveCommunicationRuntimeBundle(),
    loadSenderRoutingSnapshot("EMAIL").catch(() => null),
    loadSenderRoutingSnapshot("WHATSAPP").catch(() => null),
  ]);
  const emailSenderRow = senders.find((sender) => sender.channel === "EMAIL" && sender.enabled)?.senderEmail ?? null;
  const emailIdentity = emailSenderRow || (runtime.elasticEmail.configured ? runtime.elasticEmail.values.senderEmail : null);
  const metaSenderRow = senders.find((sender) => sender.channel === "WHATSAPP" && sender.enabled && sender.phoneNumberId);
  const whatsappSender = metaSenderRow
    ? { id: metaSenderRow.id, phoneNumberId: metaSenderRow.phoneNumberId }
    : runtime.meta.configured
      ? { id: null, phoneNumberId: runtime.meta.values.defaultPhoneNumberId }
      : null;
  return { emailIdentity, whatsappSender, email, whatsapp };
}

export type TriggerSendOutcome = { channel: "EMAIL" | "WHATSAPP"; outcome: AutomaticOutcome; reason?: string };

/**
 * Render one trigger's template for one recipient and hand it to the provider layer.
 * Returns null when the referenced template no longer exists (deleted behind the trigger).
 */
export async function sendTriggerMessage(
  trigger: { channel: string; templateId: string },
  ctx: TemplateContext,
  opts: { event: MessageTriggerEvent; locale: SupportedLocale; config: TriggerSendConfig; donationId?: string | null; purpose?: CommunicationPurposeId; attachments?: DocumentEmailAttachment[] }
): Promise<TriggerSendOutcome | null> {
  const { event, locale, config } = opts;
  const variables = ctx as unknown as Record<string, unknown>;
  const donationId = opts.donationId ?? null;

  if (trigger.channel === "EMAIL") {
    const tpl = await prisma.emailTemplate.findUnique({ where: { id: trigger.templateId } });
    if (!tpl) return null;
    const variant = resolveEmailVariant(tpl, locale);
    // Minber al-Aqsa: a stored /donation-failed link follows the recipient's language.
    const html = localizeDonationFailureLinks(await renderEmailHtml(variant.document as TReaderDocument, ctx, locale), locale);
    const subject = renderEmailSubject(variant.subject, ctx);
    const response = await sendAutomaticEmailMessage({ triggerEvent: event, templateId: tpl.id, templateName: tpl.name, locale, recipientUserId: ctx.user.id, recipientName: ctx.user.name || null, recipientEmail: ctx.user.email ?? null, renderedSubject: subject, renderedBody: html, senderEmail: config.emailIdentity, variables, donationId, purpose: opts.purpose, attachments: opts.attachments });
    return { channel: "EMAIL", outcome: response.outcome, reason: response.reason };
  }

  if (trigger.channel === "WHATSAPP") {
    const tpl = await prisma.whatsappTemplate.findUnique({ where: { id: trigger.templateId } });
    if (!tpl) return null;
    const variant = resolveWhatsappBody(tpl, locale);
    const body = localizeDonationFailureLinks(mergeText(variant.body, ctx), locale);
    const response = await sendAutomaticWhatsappMessage({ triggerEvent: event, templateId: tpl.id, templateName: tpl.name, locale, recipientUserId: ctx.user.id, recipientName: ctx.user.name || null, recipientPhone: ctx.user.phone ?? null, renderedBody: body, metaTemplate: await resolveMetaTemplateMapping(tpl, locale), sender: config.whatsappSender, variables, donationId, purpose: opts.purpose });
    return { channel: "WHATSAPP", outcome: response.outcome, reason: response.reason };
  }

  return null;
}

export async function dispatchEvent(event: MessageTriggerEvent, input: EventDispatchInput): Promise<DispatchResult> {
  const result: DispatchResult = { triggers: 0, emailsSent: 0, whatsappSent: 0, errors: 0 };
  if (input.donationId && (event === "DONATION_PAID" || event === "DONATION_FAILED" || event === "FIRST_DONATION")) void notifyDonationEvent(event, input.donationId);
  try {
    const triggers = await prisma.messageTrigger.findMany({ where: { event, enabled: true } });
    result.triggers = triggers.length;
    if (!triggers.length) return result;
    const ctx: TemplateContext | null = input.donationId ? await loadContextForDonation(input.donationId) : input.userId ? await loadContext(input.userId) : null;
    if (!ctx) {
      await writeAuditLog({ actorRole: "SYSTEM", action: "EVENT_DISPATCH_NO_CONTEXT", messageAr: `تعذّر إرسال الرسائل التلقائية عند «${triggerEventLabelAr(event)}» — بيانات المستلم غير متاحة`, metadata: { event, ...input }, stream: "TEAM" });
      return result;
    }
    const locale = pickLocale({ recipientLang: ctx.user.preferredLang });
    const config = await resolveTriggerSendConfig();

    // Minber al-Aqsa port 3: the payment-confirmation e-mail carries the thank-you certificate and the
    // receipt as PDFs. Rendered once per dispatch, only when an e-mail trigger fires; a failure only
    // drops the attachments, never the e-mail.
    let attachments: DocumentEmailAttachment[] | undefined;
    if (event === "DONATION_PAID" && input.donationId && triggers.some((trigger) => trigger.channel === "EMAIL")) {
      attachments = await donationPaidAttachments(input.donationId);
    }

    for (const trigger of triggers) {
      try {
        const sent = await sendTriggerMessage(trigger, ctx, { event, locale, config, donationId: input.donationId ?? null, attachments: trigger.channel === "EMAIL" ? attachments : undefined });
        if (!sent) continue;
        if (sent.outcome === "SENT") {
          if (sent.channel === "EMAIL") result.emailsSent += 1;
          else result.whatsappSent += 1;
        } else if (sent.outcome === "FAILED") {
          result.errors += 1;
        }
      } catch {
        result.errors += 1;
      }
    }
    // Only record a dispatch that actually did something. A trigger that matched
    // no recipient produced «حدث تلقائي DONATION_FAILED — 0 بريد، 0 واتساب»,
    // which says nothing and drowned the rows that do.
    const didSomething = result.emailsSent > 0 || result.whatsappSent > 0 || result.errors > 0;
    if (didSomething) {
      const parts = [
        result.emailsSent ? `${result.emailsSent} بريد` : null,
        result.whatsappSent ? `${result.whatsappSent} واتساب` : null,
        result.errors ? `${result.errors} فشل` : null,
      ].filter(Boolean);
      await writeAuditLog({
        actorRole: "SYSTEM",
        action: "EVENT_DISPATCH",
        // The raw enum key used to leak into the message; label it instead.
        messageAr: `رسائل تلقائية عند «${triggerEventLabelAr(event)}» — ${parts.join("، ")}`,
        metadata: { event, ...input, ...result },
        stream: "TEAM",
      });
    }
  } catch {
    result.errors += 1;
  }
  return result;
}

/** A PDF attached to an automatic e-mail (`lib/certificates/generate.ts`). */
type DocumentEmailAttachment = { filename: string; content: string; contentType: string };

/** The PDFs for a confirmed donation, or nothing if they cannot be produced right now. */
async function donationPaidAttachments(donationId: string): Promise<DocumentEmailAttachment[] | undefined> {
  try {
    const [{ ensureDonationDocuments }, { donationAttachments }, { getServerBaseUrl }] = await Promise.all([
      import("@/lib/certificates/issue"),
      import("@/lib/certificates/generate"),
      import("@/lib/server-base-url"),
    ]);
    const docs = await ensureDonationDocuments(donationId);
    if (!docs) return undefined;
    return await donationAttachments(docs, await getServerBaseUrl());
  } catch (error) {
    console.error("dispatchEvent DONATION_PAID attachments failed", { donationId, error: error instanceof Error ? error.message : String(error) });
    return undefined;
  }
}

export async function dispatchDonationPaid(donationId: string): Promise<void> {
  /* Minber al-Aqsa port 3: the certificate and receipt serials are minted here, at confirmation,
     before anything is sent. Idempotent: a replayed callback finds the same records. A failure is
     logged and never blocks the notifications. */
  try {
    const { ensureDonationDocuments } = await import("@/lib/certificates/issue");
    await ensureDonationDocuments(donationId);
  } catch (error) {
    console.error("dispatchDonationPaid issue documents failed", { donationId, error: error instanceof Error ? error.message : String(error) });
  }
  await dispatchEvent("DONATION_PAID", { donationId });
  try {
    const capi = await sendDonationServerConversions(donationId);
    if (!capi.ok && !capi.skipped) console.error("dispatchDonationPaid CAPI returned not-ok", { donationId, reason: capi.reason ?? capi.error ?? null });
  } catch { console.error("dispatchDonationPaid CAPI failed", { donationId }); }
  try {
    const donation = await prisma.donation.findUnique({ where: { id: donationId }, select: { donorId: true, amount: true, amountUSD: true, currency: true, paymentMethod: true, provider: true, locale: true } });
    if (!donation) return;
    try { await upsertProfileForUser(donation.donorId, { donationLocale: donation.locale }); } catch { console.error("dispatchDonationPaid profile sync failed", { donationId }); }
    const paidCount = await prisma.donation.count({ where: { donorId: donation.donorId, status: "PAID" } });
    if (paidCount === 1) await dispatchEvent("FIRST_DONATION", { donationId });
    try {
      await vercelTrack("donation_paid_server", { donation_id: donationId, amount: donation.amount ?? 0, amount_usd: donation.amountUSD ?? donation.amount ?? 0, currency: donation.currency ?? "USD", donation_type: "ONE_TIME", payment_method: donation.paymentMethod ?? null, gateway: donation.provider ?? null, is_first_donation: paidCount === 1 });
    } catch { console.error("Vercel donation_paid_server track failed"); }
  } catch { console.error("dispatchDonationPaid first-donation check failed", { donationId }); }
}
