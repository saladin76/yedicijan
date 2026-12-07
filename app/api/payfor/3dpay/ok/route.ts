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
import { mergePayForProviderRaw, payForCallbackLocale, payForErrorMessage, redactPayForResponse, verifyPayForRequestEcho, verifyPayForResponseHash } from "@/lib/payfor";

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

  // Log full bank response for debugging
  console.log("[PayFor OK] Bank response:", JSON.stringify(redactPayForResponse(raw), null, 2));

  const orderId = String(raw.OrderId || raw.orderId || "");
  const procReturnCode = String(raw.ProcReturnCode || raw.ProcReturnCode?.toString?.() || raw.procReturnCode || "");
  const txnResult = String(raw.TxnResult || raw.txnResult || "");
  const errorMessage = payForErrorMessage(raw);
  const authCode = String(raw.AuthCode || raw.authCode || "");
  const hostRefNum = String(raw.HostRefNum || raw.hostRefNum || "");
  const threeDStatus = String(raw["3DStatus"] ?? "");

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

      // Idempotency: if already confirmed by a prior callback, just redirect to success
      if (donation.paidAt !== null) return { ok: true as const };

      /* Nothing changes without proof the callback is genuine and about this donation: the bank's
         signature, or our own request signature echoed back (3D-stage failures carry only that).
         A forged POST is ignored and the donor simply sees the failure page. */
      const genuine = (orderId === donation.id || (!!donation.providerOrderId && orderId === donation.providerOrderId))
        && (verifyPayForResponseHash(raw, process.env.PAYFOR_MERCHANT_PASS) || verifyPayForRequestEcho(raw, process.env.PAYFOR_MERCHANT_PASS));
      if (!genuine) {
        console.error("[PayFor OK] callback not authenticated; donation left unchanged", { donationId: donation.id, procReturnCode });
        return { ok: false as const, reason: "unverified" as const };
      }

      // Basic linkage check
      if (donation.providerOrderId && orderId && donation.providerOrderId !== orderId) {
        await tx.donation.update({
          where: { id: donation.id },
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

      // 3D Secure is the only mode this merchant runs. A payment settles only when
      // the bank both authenticated the cardholder in full (3DStatus 1 — 2/3/4 are
      // "half 3D" attempts) and approved the charge (ProcReturnCode 00). A bare
      // TxnResult "Success" is no longer enough on its own.
      const snapshot = (donation.providerRaw as { payforRequest?: { purchAmount?: string } } | null)
        ?.payforRequest;
      const amountMatches =
        !snapshot?.purchAmount ||
        Number(raw.PurchAmount) === Number(snapshot.purchAmount);
      const isSuccess =
        procReturnCode === "00" &&
        threeDStatus === "1" &&
        amountMatches;
      if (!isSuccess) {
        await tx.donation.update({
          where: { id: donation.id },
          data: {
            status: "FAILED",
            provider: "PAYFOR",
            providerProcReturnCode: procReturnCode || null,
            providerTxnResult: txnResult || null,
            providerAuthCode: authCode || null,
            providerHostRefNum: hostRefNum || null,
            providerErrorMessage:
              errorMessage ||
              (!amountMatches
                ? `Amount mismatch (expected ${snapshot?.purchAmount}, got ${raw.PurchAmount})`
                : threeDStatus !== "1"
                  ? `3D Secure not completed (3DStatus ${threeDStatus || "empty"})`
                  : "Payment failed"),
            providerRaw: mergePayForProviderRaw(donation.providerRaw, raw) as Prisma.InputJsonValue,
          },
        });
        return { ok: false as const, reason: "failed" as const };
      }

      /* Minber al-Aqsa treats an approval the bank did not sign (ResponseHash) as unconfirmed. Here it is
         only recorded in the log for now: the rule is switched on once a real approval is seen to verify. */
      if (!verifyPayForResponseHash(raw, process.env.PAYFOR_MERCHANT_PASS)) {
        console.warn("[PayFor OK] approval accepted on the request echo; ResponseHash did not verify", { donationId: donation.id });
      }

      await tx.donation.update({
        where: { id: donation.id },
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

      // Apply increments only on confirmed payment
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

