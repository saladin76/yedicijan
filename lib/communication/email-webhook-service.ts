import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { markDeliveryStatus } from "./delivery-log-service";
import { shouldApplyDeliveryStatus } from "./delivery-status-progress";
import { recomputeCampaignCountersFor } from "./campaign-counter-service";
import type { NormalizedEmailEvent } from "./providers/elastic-email/webhook-events";
import { suppressEmailRecipient } from "./email-suppression";

/**
 * Processes normalized Elastic Email delivery events: stores each as an idempotent
 * CommunicationProviderEvent and advances the matching CommunicationDelivery.
 *
 * A database write failure THROWS. The caller must answer non-2xx so the provider retries the batch.
 * Each event's side effects (suppression, delivery status) are applied before its provider-event row is
 * written, so a failed attempt leaves no "processed" marker and the retry re-applies it. Re-application is
 * idempotent: a stored event is skipped as a duplicate, and status changes only move forward.
 */

export type EmailWebhookSummary = {
  received: number;
  processed: number;
  duplicates: number;
  deliveryUpdates: number;
  unmatched: number;
  campaignUpdates: number;
  /** Recipients opted out by this batch (unsubscribe / complaint / hard bounce). */
  suppressed: number;
};

async function alreadyRecorded(idempotencyKey: string): Promise<boolean> {
  // `idempotencyKey` carries `@unique` in schema.prisma, but on MongoDB that constraint only
  // exists once the index has actually been created on the database. It had not been, so P2002
  // never fired and the 15-minute event-sync cron re-inserted every event it saw on every run,
  // 864 stored rows for 76 distinct events. Checking first makes the guard hold regardless of
  // index state. A failed read propagates: it must not be read as "not seen".
  const seen = await prisma.communicationProviderEvent.findFirst({ where: { idempotencyKey }, select: { id: true } });
  return seen !== null;
}

/** Returns false for a duplicate (unique-key race). Any other error propagates so the webhook answers non-2xx. */
async function recordEvent(data: {
  deliveryId: string | null;
  eventType: string;
  providerMessageId: string;
  recipient: string | null;
  status: string;
  errorMessage: string | null;
  idempotencyKey: string;
  payloadSanitized: Prisma.InputJsonValue;
}): Promise<boolean> {
  try {
    await prisma.communicationProviderEvent.create({
      data: {
        deliveryId: data.deliveryId,
        channel: "EMAIL",
        provider: "ELASTIC_EMAIL",
        eventType: data.eventType,
        providerMessageId: data.providerMessageId,
        recipient: data.recipient,
        payloadSanitized: data.payloadSanitized,
        processedAt: new Date(),
        status: data.status,
        errorMessage: data.errorMessage,
        idempotencyKey: data.idempotencyKey,
      },
    });
    return true;
  } catch (error) {
    // Unique idempotencyKey violation → already processed. Any other error is a real write failure.
    if (typeof error === "object" && error && (error as { code?: string }).code === "P2002") return false;
    console.error("recordEmailEvent failed", error);
    throw error;
  }
}

export async function processElasticEmailEvents(events: NormalizedEmailEvent[]): Promise<EmailWebhookSummary> {
  const summary: EmailWebhookSummary = { received: events.length, processed: 0, duplicates: 0, deliveryUpdates: 0, unmatched: 0, campaignUpdates: 0, suppressed: 0 };
  if (!process.env.DATABASE_URL) return summary;

  // Campaigns whose deliveries moved in this batch. Their headline counters were written from the
  // provider's *acceptance* at send time, so every correction applied below leaves the campaign
  // header overstating success until it is re-derived.
  const touchedCampaigns = new Set<string>();

  for (const event of events) {
    // A stored event is a fully applied one: its side effects ran before its row was written.
    if (await alreadyRecorded(event.idempotencyKey)) {
      summary.duplicates += 1;
      continue;
    }

    // Lookup errors propagate. Treating them as "no delivery" would record the event as unmatched and
    // the provider's retry would then be skipped as a duplicate, losing the status change.
    const delivery = await prisma.communicationDelivery.findFirst({
      where: { providerMessageId: event.providerMessageId },
      select: { id: true, status: true, campaignId: true },
    });

    // Consent is a fact about the ADDRESS, so it is applied before the delivery
    // lookup: an unsubscribe still has to stop future mail even when the
    // message it arrived on belongs to no delivery row we can find (a send from
    // before this system, or one whose providerMessageId was never stored).
    // suppressEmailRecipient reports a failed write as applied=false rather than throwing. A non-empty
    // address with a database available always yields applied=true, so false here means the write failed.
    if (event.suppression !== "none" && event.recipient?.trim()) {
      const result = await suppressEmailRecipient(event.recipient, event.suppression);
      if (!result.applied) throw new Error("EMAIL_SUPPRESSION_NOT_APPLIED");
      summary.suppressed += 1;
    }

    if (delivery && shouldApplyDeliveryStatus(delivery.status, event.status)) {
      const res = await markDeliveryStatus(delivery.id, event.status, {
        providerMessageId: event.providerMessageId,
        errorMessage: event.errorMessage,
      });
      if (!res.ok) throw new Error("EMAIL_DELIVERY_UPDATE_FAILED");
      summary.deliveryUpdates += 1;
      if (delivery.campaignId) touchedCampaigns.add(delivery.campaignId);
    }

    const inserted = await recordEvent({
      deliveryId: delivery?.id ?? null,
      eventType: event.eventType,
      providerMessageId: event.providerMessageId,
      recipient: event.recipient,
      status: event.status,
      errorMessage: event.errorMessage,
      idempotencyKey: event.idempotencyKey,
      payloadSanitized: {
        kind: "status",
        status: event.status,
        recipient: event.recipient,
        occurredAt: event.occurredAt,
        error: event.errorMessage,
      },
    });
    if (!inserted) {
      summary.duplicates += 1;
      continue;
    }
    summary.processed += 1;
    if (!delivery) summary.unmatched += 1;
  }

  // A counter failure propagates (non-2xx). Note the events are already stored by now, so a retry is
  // skipped as duplicates and does not re-derive these counters; they stay stale until the next
  // delivery change for the same campaign re-runs the recompute.
  summary.campaignUpdates = await recomputeCampaignCountersFor(touchedCampaigns);
  return summary;
}
