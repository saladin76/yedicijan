import { after, NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { publicOrigin } from "@/lib/public-origin";
import { prisma } from "@/lib/prisma";
// Donate (success) CAPI now fires server-side from `dispatchDonationPaid`
// the moment the donation flips to PAID — that's the only path that
// reliably catches donors whose browser never returns from 3DS (mobile
// tab killed, ad-blocker, slow network, no Pixel ID configured). The
// /success page still triggers /api/donations/:id/track-conversion as a
// fallback claim + to fire the browser Pixel using the same stable
// event_id so Meta dedupes browser ↔ server into one conversion.
// DonateFailed stays here so abandoned-card lookalike audiences still
// get the signal on bank rejects.
import { sendDonationFailedConversions } from "@/lib/tracking/donation-conversion-server";
import { dispatchDonationPaid, dispatchEvent } from "@/lib/events/dispatch";
import {
  decidePayForOkCallback,
  mergePayForProviderRaw,
  payForCallbackLocale,
  payForErrorMessage,
  redactPayForResponse,
  type PayForOkDecision,
} from "@/lib/payfor";

export async function POST(req: NextRequest) {
  const origin = publicOrigin(req);
  const { searchParams } = new URL(req.url);
  const donationId = searchParams.get("donationId") || "";
  const locale = payForCallbackLocale(searchParams.get("locale"));
  // The bank posts here; the result page is followed with GET, never by replaying the bank's POST.
  const redirect = (url: URL) => NextResponse.redirect(url, 303);

  if (!donationId) {
    return redirect(new URL(`/${locale}/donation-failed`, origin));
  }

  const form = await req.formData();
  const raw = Object.fromEntries(form.entries());

  // Log the bank response with card and secret fields redacted.
  console.log("[PayFor OK] Bank response:", JSON.stringify(redactPayForResponse(raw), null, 2));

  const orderId = String(raw.OrderId || raw.orderId || "");
  const procReturnCode = String(raw.ProcReturnCode || raw.procReturnCode || "");
  const txnResult = String(raw.TxnResult || raw.txnResult || "");
  const errorMessage = payForErrorMessage(raw);
  const authCode = String(raw.AuthCode || raw.authCode || "");
  const hostRefNum = String(raw.HostRefNum || raw.hostRefNum || "");

  try {
    const result = await prisma.$transaction(async (tx) => {
      const donation = await tx.donation.findUnique({
        where: { id: donationId },
        include: {
          items: true,
          categoryItems: true,
        },
      });
      if (!donation) return { ok: false as const, reason: "not_found" as const };

      // Idempotency: a donation that is already settled is never changed again. Redirect to success.
      if (donation.paidAt !== null) return { ok: true as const };

      /* Nothing changes without proof the callback is genuine and about this donation. The OrderId must link
         to this donation, and the callback must be signed. A valid ResponseHash is required for an approval.
         The request echo is public, so it only covers declines and 3D failures. See decidePayForOkCallback. */
      const orderLinked = (orderId === donation.id || (!!donation.providerOrderId && orderId === donation.providerOrderId));
      const snapshot = (donation.providerRaw as { payforRequest?: { purchAmount?: string } } | null)?.payforRequest;
      const decision: PayForOkDecision = orderLinked
        ? decidePayForOkCallback({
            response: raw,
            donationId: donation.id,
            providerOrderId: donation.providerOrderId,
            snapshotPurchAmount: snapshot?.purchAmount ?? null,
            merchantPass: process.env.PAYFOR_MERCHANT_PASS,
          })
        : { action: "ignore", reason: "unauthenticated" };
      const genuine = decision.action !== "ignore";
      if (!genuine) {
        // Sanitized: no card, merchant password or raw body is logged.
        console.error("[PayFor OK] callback not settled", {
          donationId: donation.id,
          reason: decision.action === "ignore" ? decision.reason : "unknown",
          procReturnCode,
        });
        return { ok: false as const, reason: "unverified" as const };
      }

      if (decision.action === "order_mismatch") {
        await tx.donation.updateMany({
          where: { id: donation.id, paidAt: null },
          data: {
            status: "FAILED",
            provider: "PAYFOR",
            providerProcReturnCode: procReturnCode || null,
            providerTxnResult: txnResult || null,
            providerAuthCode: authCode || null,
            providerHostRefNum: hostRefNum || null,
            providerErrorMessage: `OrderId mismatch`,
            providerRaw: mergePayForProviderRaw(donation.providerRaw, raw) as Prisma.InputJsonValue,
          },
        });
        return { ok: false as const, reason: "order_mismatch" as const };
      }

      if (decision.action === "fail") {
        await tx.donation.updateMany({
          where: { id: donation.id, paidAt: null },
          data: {
            status: "FAILED",
            provider: "PAYFOR",
            providerProcReturnCode: procReturnCode || null,
            providerTxnResult: txnResult || null,
            providerAuthCode: authCode || null,
            providerHostRefNum: hostRefNum || null,
            providerErrorMessage: errorMessage || decision.message,
            providerRaw: mergePayForProviderRaw(donation.providerRaw, raw) as Prisma.InputJsonValue,
          },
        });
        return { ok: false as const, reason: "failed" as const };
      }

      // decision.action === "settle": the bank signed the approval (ResponseHash), 3DStatus is 1, TxnResult is
      // Success, and PurchAmount equals the snapshot recorded at initiate.
      // A FAILED row has been decided and is never settled, even by a later signed approval.
      // A PENDING row, or a legacy row (PAID with paidAt null), is unsettled and may be settled here.
      if (donation.status === "FAILED") return { ok: false as const, reason: "already_failed" as const };
      // The conditional update is the only place a donation becomes PAID. A concurrent or replayed callback
      // matches no row, so the campaign and category totals are incremented at most once.
      const settled = await tx.donation.updateMany({
        where: { id: donation.id, paidAt: null },
        data: {
          status: "PAID",
          paidAt: new Date(),
          provider: "PAYFOR",
          providerProcReturnCode: procReturnCode || null,
          providerTxnResult: txnResult || null,
          providerAuthCode: authCode || null,
          providerHostRefNum: hostRefNum || null,
          providerErrorMessage: null,
          providerRaw: mergePayForProviderRaw(donation.providerRaw, raw) as Prisma.InputJsonValue,
        },
      });
      if (settled.count !== 1) return { ok: true as const };

      // Apply increments only on confirmed payment, and only for the call that performed the transition.
      for (const item of donation.items) {
        await tx.campaign.update({
          where: { id: item.campaignId },
          data: { currentAmount: { increment: item.amountUSD ?? item.amount } },
        });
      }
      for (const item of donation.categoryItems) {
        await tx.category.update({
          where: { id: item.categoryId },
          data: { currentAmount: { increment: item.amountUSD ?? item.amount } },
        });
      }

      return { ok: true as const };
    });

    if (result.ok) {
      // After the redirect is sent, and to completion: the receipt, alerts and conversions must not be dropped.
      after(() => dispatchDonationPaid(donationId));
      return redirect(new URL(`/${locale}/success/${donationId}`, origin));
    }
    if (result.reason === "failed") {
      after(() => Promise.allSettled([dispatchEvent("DONATION_FAILED", { donationId }), sendDonationFailedConversions(donationId)]));
    }
    if (result.reason === "order_mismatch") {
      after(() => sendDonationFailedConversions(donationId));
    }

    return redirect(
      new URL(`/${locale}/donation-failed?donationId=${encodeURIComponent(donationId)}`, origin)
    );
  } catch (e) {
    console.error("PayFor OK callback error:", e);
    return redirect(
      new URL(`/${locale}/donation-failed?donationId=${encodeURIComponent(donationId)}`, origin)
    );
  }
}
