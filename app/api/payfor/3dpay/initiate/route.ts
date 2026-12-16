import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { publicOrigin } from "@/lib/public-origin";
import crypto from "crypto";
import {
  formatPayForPurchAmount,
  payForLang,
  payForHash,
  payForCallbackLocale,
} from "@/lib/payfor";
import {
  convertAmountInCurrencyToTry,
  getUsdBaseRatesForServer,
} from "@/lib/exchange/rates-service";
import { decryptCard } from "@/lib/card-crypto";
import { resolveGateway } from "@/lib/payment-gateway";

/** Convert any amount to TRY using USD-base rates from the database (same as donations). */
async function toTRY(amount: number, fromCurrency: string): Promise<number> {
  const rates = await getUsdBaseRatesForServer();
  return convertAmountInCurrencyToTry(amount, fromCurrency, rates);
}

type InitiateBody = {
  donationId: string;
  locale?: string;
  /** Optional saved-card id. When provided, the server fills Pan/Expiry/CardHolderName
   *  in the returned fields by decrypting the stored card. Only the user's own cards
   *  are accepted. The browser still appends Cvv2 (CVC isn't stored). */
  savedCardId?: string;
};

export async function POST(req: NextRequest) {
  // Emergency switch (/dashboard/security): while donations are paused, no new payment starts.
  // Lazy and fail-open: a problem reading the switch never stops a donation.
  const paused = await import("@/lib/site-security/emergency").then((m) => m.emergencyResponse(req)).catch(() => null);
  if (paused) return paused;
  try {
    const session = await getServerSession(authOptions);

    // Master kill-switch: if the admin disabled PayFor in GlobalSettings, every
    // one-time donation goes through Albaraka instead. Refuse to initiate a 3D
    // Secure session regardless of what the client requested. The dialogs
    // already gate the UI on the same flag — this is the server-side belt.
    const settings = await prisma.globalSettings.findFirst({
      orderBy: { createdAt: "asc" },
      select: { payforEnabled: true },
    });
    if (settings && settings.payforEnabled === false) {
      return NextResponse.json(
        { error: "PayFor gateway is disabled. This donation routes to Albaraka." },
        { status: 403 }
      );
    }

    const body = (await req.json()) as Partial<InitiateBody>;
    const donationId = String(body.donationId || "").trim();
    if (!donationId) {
      return NextResponse.json({ error: "donationId is required" }, { status: 400 });
    }

    const donation = await prisma.donation.findUnique({
      where: { id: donationId },
      include: { items: true, categoryItems: true },
    });
    if (!donation) {
      return NextResponse.json({ error: "Donation not found" }, { status: 404 });
    }
    // Authenticated users: verify ownership. Guests have no session — trust the donationId.
    if (session?.user?.id && donation.donorId !== session.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    // A settled donation is never sent to the bank again (double click, back button, replayed request).
    // Settled means `paidAt` is set. A new donation is "PENDING" (no paidAt) until the bank's OK callback settles it.
    if (donation.paidAt) {
      return NextResponse.json({ error: "This donation is already paid", code: "ALREADY_PAID" }, { status: 409 });
    }
    if (donation.status === "FAILED") {
      return NextResponse.json(
        { error: `Donation has already failed (status=${donation.status})` },
        { status: 400 }
      );
    }
    // Enforce the same routing the dialogs use: PayFor takes every currency except
    // lira, which belongs to Albaraka.
    const resolved = resolveGateway({
      payforEnabled: settings?.payforEnabled ?? true,
      currency: donation.currency,
    });
    if (resolved !== "PAYFOR") {
      return NextResponse.json(
        { error: `This donation routes to ${resolved}, not PayFor.` },
        { status: 403 }
      );
    }
    const gatewayUrl = process.env.PAYFOR_3DPAY_URL;
    const mbrId = process.env.PAYFOR_MBR_ID;
    const merchantId = process.env.PAYFOR_MERCHANT_ID;
    const merchantPass = process.env.PAYFOR_MERCHANT_PASS;
    const userCode = process.env.PAYFOR_USER_CODE;
    const userPass = process.env.PAYFOR_USER_PASS;

    if (!gatewayUrl || !mbrId || !merchantId || !merchantPass || !userCode || !userPass) {
      return NextResponse.json(
        { error: "PayFor is not configured on server" },
        { status: 500 }
      );
    }

    // Use APP_URL env var so OkUrl/FailUrl match the bank's registered MerchantHomeUrl.
    // Without this, localhost:3000 is sent and the bank's 3D auth server rejects it.
    const origin = publicOrigin(req);
    const locale = payForCallbackLocale((body.locale ?? donation.locale ?? "en").toString());

    const orderId = donation.id; // within 50 chars (ObjectId)
    const txnType = "Auth";
    const installmentCount = "0";

    // Ziraat Katılım merchant account is TRY-only (M050 if other currency sent).
    // Always charge in TRY; convert if the donation was recorded in another currency.
    const tryAmount = await toTRY(donation.totalAmount, donation.currency);
    const currency = "949"; // TRY
    const purchAmount = formatPayForPurchAmount(tryAmount);
    const rnd = cryptoRandom(24);

    const okUrl = `${origin}/api/payfor/3dpay/ok?donationId=${encodeURIComponent(
      donation.id
    )}&locale=${encodeURIComponent(locale)}`;
    const failUrl = `${origin}/api/payfor/3dpay/fail?donationId=${encodeURIComponent(
      donation.id
    )}&locale=${encodeURIComponent(locale)}`;

    // Hash = hex(SHA1(MbrId + OrderId + PurchAmount + OkUrl + FailUrl + TxnType + InstallmentCount + Rnd + MerchantPass))
    // Docs formula confirmed; MerchantID and UserCode are NOT part of the hash for this bank.
    // The concatenation ends with MerchantPass, so it lives only inside payForHash and is never logged.
    const hash = payForHash({
      mbrId,
      orderId,
      purchAmount,
      okUrl,
      failUrl,
      txnType,
      installmentCount,
      rnd,
      merchantPass,
    });

    await prisma.donation.update({
      where: { id: donation.id },
      data: {
        locale,
        provider: "PAYFOR",
        providerOrderId: orderId,
        providerTxnType: txnType,
        // What we asked the bank to charge. The ok callback compares the bank's
        // PurchAmount against it, so a swapped amount can't settle the donation.
        // Kept alongside whatever was already recorded; the callbacks add the bank's answer next to it.
        providerRaw: {
          ...(typeof donation.providerRaw === "object" && donation.providerRaw && !Array.isArray(donation.providerRaw)
            ? (donation.providerRaw as Record<string, unknown>)
            : {}),
          payforRequest: {
            orderId,
            purchAmount,
            currency,
            originalAmount: donation.totalAmount,
            originalCurrency: donation.currency,
            conversionRate: donation.totalAmount > 0 ? tryAmount / donation.totalAmount : null,
            txnType,
            createdAt: new Date().toISOString(),
          },
        } as Prisma.InputJsonValue,
      },
    });

    // The browser posts these fields straight to the bank, so they are returned here. Hash is the request
    // signature and is public by design: it proves only that a callback is about this order, never payment.
    // Approval is decided by the bank's ResponseHash in the OK callback (lib/payfor.ts decidePayForOkCallback).
    const formFields: Record<string, string> = {
      MbrId: mbrId,
      MerchantID: merchantId,
      UserCode: userCode,
      UserPass: userPass,
      SecureType: "3DPay",
      TxnType: txnType,
      InstallmentCount: installmentCount,
      Currency: currency,
      OkUrl: okUrl,
      FailUrl: failUrl,
      OrderId: orderId,
      PurchAmount: purchAmount,
      Lang: payForLang(locale),
      MOTO: "0",
      Rnd: rnd,
      Hash: hash,
      // For new cards: Pan/Expiry/Cvv2/CardHolderName are added client-side and posted
      //   directly browser → bank.
      // For saved cards: Pan/Expiry/CardHolderName are filled below from decrypted DB
      //   row; the browser still appends Cvv2 (CVC isn't stored).
    };

    // Saved-card path: decrypt the stored PAN and pass it to the bank.
    // PayFor returns MR07 "Request CardBrand Error" if the PAN is masked
    // (asterisks), which is what happened before we wired this flow up.
    const savedCardId = body.savedCardId?.trim();
    if (savedCardId) {
      if (!session?.user?.id) {
        return NextResponse.json(
          { error: "Authentication required for saved cards" },
          { status: 401 }
        );
      }
      const savedCard = await prisma.creditCard.findUnique({
        where: { id: savedCardId },
        select: {
          userId: true,
          cardNumber: true,
          expiryDate: true,
          cardholderName: true,
        },
      });
      if (!savedCard || savedCard.userId !== session.user.id) {
        return NextResponse.json(
          { error: "Saved card not found" },
          { status: 404 }
        );
      }
      let pan: string;
      try {
        pan = decryptCard(savedCard.cardNumber).replace(/\D/g, "");
      } catch {
        return NextResponse.json(
          { error: "Failed to decrypt saved card" },
          { status: 500 }
        );
      }
      // Stored as "MM/YY" → PayFor wants "MMYY"
      const expiry = (savedCard.expiryDate || "").replace(/\D/g, "");
      formFields.Pan = pan;
      formFields.Expiry = expiry;
      formFields.CardHolderName = savedCard.cardholderName ?? "";
    }

    /* On the saved-card path `formFields` carries a decrypted card number, so the object is never
       spread into a log: only the non-card, non-secret fields are named. */
    console.log("[PayFor INITIATE] Sending fields to bank:", {
      MbrId: formFields.MbrId,
      MerchantID: formFields.MerchantID,
      SecureType: formFields.SecureType,
      TxnType: formFields.TxnType,
      InstallmentCount: formFields.InstallmentCount,
      Currency: formFields.Currency,
      OkUrl: formFields.OkUrl,
      FailUrl: formFields.FailUrl,
      OrderId: formFields.OrderId,
      PurchAmount: formFields.PurchAmount,
      Lang: formFields.Lang,
      cardSource: formFields.Pan ? "saved" : "browser",
    });

    return NextResponse.json({
      actionUrl: gatewayUrl,
      fields: formFields,
    });
  } catch (error) {
    console.error("PayFor initiate error:", error);
    return NextResponse.json({ error: "Failed to initiate payment" }, { status: 500 });
  }
}

function cryptoRandom(len: number) {
  // URL-safe-ish random string
  return crypto
    .randomBytes(Math.ceil(len / 2))
    .toString("hex")
    .slice(0, len);
}

