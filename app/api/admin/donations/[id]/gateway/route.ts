import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { prisma } from "@/lib/prisma";
import { sessionHasDashboardPermission } from "@/lib/dashboard/permissions";
import { donationCardLastFour } from "@/lib/donations/card-last-four";
import { flattenGatewayRaw } from "@/lib/donations/gateway-raw";
import { gatewayDisplayAmounts } from "@/lib/donations/gateway-diagnostics";
import { donationPaymentEvidence } from "@/lib/donations/payment-evidence";

/**
 * What the payment gateway told us about one donation (ported from Minber al-Aqsa): the references a
 * finance user needs to find the transaction in Albaraka's or Ziraat's (PayFor) own panel, and the
 * gateway's stored raw answer with every secret masked.
 *
 * Read only: fetched on demand by the gateway popup in the donation tables, so the tables never carry
 * `providerRaw`. It never calls a gateway and never changes a donation. Minber's PayPal inspection,
 * Stripe references and refund/void ledger summary are not ported (payment rules).
 */
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const allowed = (["revenue", "referrals"] as const).some((p) => sessionHasDashboardPermission(session, p));
  if (!allowed) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await params;
  if (!/^[a-f0-9]{24}$/i.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const donation = await prisma.donation.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      amount: true,
      currency: true,
      totalAmount: true,
      amountUSD: true,
      createdAt: true,
      paidAt: true,
      paymentMethod: true,
      provider: true,
      providerOrderId: true,
      providerTxnType: true,
      providerProcReturnCode: true,
      providerTxnResult: true,
      providerAuthCode: true,
      providerHostRefNum: true,
      providerErrorMessage: true,
      providerRaw: true,
      cardDetails: { select: { cardNumber: true } },
      billingReason: true,
    },
  });
  if (!donation) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { entries: raw, truncated: rawTruncated } = flattenGatewayRaw(donation.providerRaw);
  const evidence = donationPaymentEvidence(donation);

  return NextResponse.json({
    id: donation.id,
    financialSummary: null,
    provider: donation.provider,
    paymentMethod: donation.paymentMethod,
    status: donation.status,
    amount: donation.amount,
    currency: donation.currency,
    totalAmount: donation.totalAmount,
    amountUSD: donation.amountUSD,
    // Yedicihan stores no separate settled amount; the requested amount is the record.
    paidAmount: null,
    paidCurrency: null,
    ...gatewayDisplayAmounts(donation),
    securityMode: evidence.securityMode,
    createdAt: donation.createdAt,
    paidAt: donation.paidAt,
    billingReason: donation.billingReason,
    refs: {
      providerOrderId: donation.providerOrderId,
      providerAuthCode: donation.providerAuthCode,
      providerHostRefNum: donation.providerHostRefNum,
      cardLast4: donationCardLastFour({ providerRaw: donation.providerRaw, legacyPan: donation.cardDetails?.cardNumber }),
      maskedPan: null,
    },
    txn: {
      type: donation.providerTxnType,
      result: donation.providerTxnResult,
      returnCode: evidence.bankResponseCode,
      errorMessage: donation.providerErrorMessage,
    },
    raw,
    rawTruncated,
  }, { headers: { "Cache-Control": "private, no-store" } });
}
