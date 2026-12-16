import crypto from "crypto";
import { isValidLocale } from "@/lib/locales";

export type PayForCurrencyCode = "949" | "840" | "978";

export function payForCurrencyCode(currency: string): PayForCurrencyCode {
  const c = String(currency || "").toUpperCase();
  if (c === "TRY" || c === "TL") return "949";
  if (c === "EUR") return "978";
  return "840"; // default USD
}

export function payForLang(locale?: string): "TR" | "EN" {
  const l = String(locale || "").toLowerCase();
  return l === "tr" ? "TR" : "EN";
}

export function formatPayForPurchAmount(amount: number): string {
  // PayFor expects a dot-decimal string (e.g. "10.00").
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) return "0.00";
  return n.toFixed(2);
}

/**
 * Ziraat Katılım PayFor 3DPay hash.
 * Formula: hex(SHA1(MbrId + OrderId + PurchAmount + OkUrl + FailUrl + TxnType + InstallmentCount + Rnd + MerchantPass))
 * NOTE: MerchantID and UserCode are NOT part of the hash for this bank.
 *       Output is base64 (standard for Turkish bank PayFor MPI implementations).
 */
export function payForHash(params: {
  mbrId: string;
  orderId: string;
  purchAmount: string;
  okUrl: string;
  failUrl: string;
  txnType: string;
  installmentCount: string;
  rnd: string;
  merchantPass: string;
}): string {
  const raw =
    params.mbrId +
    params.orderId +
    params.purchAmount +
    params.okUrl +
    params.failUrl +
    params.txnType +
    params.installmentCount +
    params.rnd +
    params.merchantPass;

  return crypto.createHash("sha1").update(raw, "utf8").digest("base64");
}

/**
 * The bank's signature on a 3DPay callback.
 * Formula: base64(SHA1(MerchantID + MerchantPass + OrderId + AuthCode + ProcReturnCode + ResponseRnd))
 *
 * Derived from production callbacks rather than a document: it reproduces the
 * `ResponseHash` of every authorised response we hold, approved and declined.
 * The one exception is an MPI-stage failure (V034, the card never reached
 * authorisation), which is signed differently and which is never a payment.
 *
 * It does NOT cover TxnResult, 3DStatus or PurchAmount. Those are checked separately
 * in decidePayForOkCallback. Only this hash, which needs the merchant password, can
 * authenticate an approval.
 */
export function payForResponseHash(response: Record<string, unknown>, merchantPass: string): string {
  const field = (key: string) => String(response[key] ?? "");
  const raw =
    field("MerchantID") +
    merchantPass +
    field("OrderId") +
    field("AuthCode") +
    field("ProcReturnCode") +
    field("ResponseRnd");
  return crypto.createHash("sha1").update(raw, "utf8").digest("base64");
}

/** True only when the callback carries a `ResponseHash` that matches our own computation. */
export function verifyPayForResponseHash(
  response: Record<string, unknown>,
  merchantPass: string | undefined
): boolean {
  const provided = String(response.ResponseHash ?? "");
  if (!provided || !merchantPass) return false;
  const expected = payForResponseHash(response, merchantPass);
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Our own 3DPay request signature as the bank echoes it back (MbrId … Rnd, with `Hash`).
 *
 * This value is NOT secret: `initiate` returns the request `Hash` to every anonymous caller because the
 * bank form needs it. It therefore proves only that the callback refers to an order we started (and that
 * the MbrId/OrderId/PurchAmount/URLs/Rnd are unchanged). It is never proof of payment. Approvals require
 * verifyPayForResponseHash, which the bank signs with the merchant password. The echo is still accepted
 * for 3D-stage failures (V034, MR…), which the bank signs with the request hash rather than ResponseHash.
 */
export function verifyPayForRequestEcho(response: Record<string, unknown>, merchantPass: string | undefined): boolean {
  const provided = String(response.Hash ?? "");
  if (!provided || !merchantPass) return false;
  const field = (key: string) => String(response[key] ?? "");
  const expected = payForHash({
    mbrId: field("MbrId"), orderId: field("OrderId"), purchAmount: field("PurchAmount"), okUrl: field("OkUrl"),
    failUrl: field("FailUrl"), txnType: field("TxnType"), installmentCount: field("InstallmentCount"), rnd: field("Rnd"), merchantPass,
  });
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Record a bank response without discarding the request snapshot (ported from Minber al-Aqsa).
 *
 * `initiate` writes `payforRequest` into `providerRaw` — what we actually asked the bank to
 * charge. Both callbacks used to overwrite the whole column with the bank's POST body, which
 * threw that away, so reconciliation lost what the donor was asked to pay.
 */
export function mergePayForProviderRaw(
  existing: unknown,
  response: Record<string, unknown>
): Record<string, unknown> {
  const base =
    typeof existing === "object" && existing && !Array.isArray(existing) ? (existing as Record<string, unknown>) : {};
  return { ...base, payforResponse: response };
}

/**
 * Strip anything card-shaped or secret out of a bank response before it is logged (ported from
 * Minber al-Aqsa). The body is the bank's to shape, so keys are matched by name: a field we have
 * never seen is redacted on the way in. The last four characters are kept when there are more.
 */
const PAYFOR_SENSITIVE_KEY = /pan|card *(no|number)|cvv|cvc|expiry|expdate|pass|secret|hash|mac/i;
export function redactPayForResponse(raw: Record<string, unknown>): Record<string, unknown> {
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!PAYFOR_SENSITIVE_KEY.test(key)) {
      safe[key] = value;
      continue;
    }
    const text = String(value ?? "");
    safe[key] = text.length > 4 ? `***${text.slice(-4)}` : "***";
  }
  return safe;
}

/** The bank's own reason for a decline. PayFor sends it as `ErrMsg`, not `ErrorMessage`. */
export function payForErrorMessage(response: Record<string, unknown>): string {
  for (const key of ["ErrMsg", "ErrorMessage", "errorMessage", "ErrorData"]) {
    const value = String(response[key] ?? "").trim();
    if (value) return value.slice(0, 300);
  }
  return "";
}

/** A locale taken from a callback URL is only used in a redirect path when it is one of ours. */
export function payForCallbackLocale(value: string | null | undefined): string {
  const v = String(value ?? "").toLowerCase();
  return isValidLocale(v) ? v : "en";
}

export type PayForOkDecision =
  /** Approved, authenticated by the bank's ResponseHash, 3DStatus 1, same amount as requested. */
  | { action: "settle" }
  /** Not authenticated, or an approval the bank did not sign, or an amount we cannot check. Nothing changes. */
  | { action: "ignore"; reason: "unauthenticated" | "unsigned_approval" | "unverifiable_amount" }
  /** Authenticated, but the OrderId is linked to a different provider order. */
  | { action: "order_mismatch" }
  /** Authenticated decline or 3D failure. The donation becomes FAILED. */
  | { action: "fail"; message: string };

/**
 * Decides what a PayFor OK callback may do to a donation. Pure, so it can be tested without the database.
 *
 * Rules, in order:
 * 1. The OrderId must be the donation id or its providerOrderId. Otherwise: ignore.
 * 2. The callback must be signed: a valid ResponseHash, or our request Hash echoed back.
 *    The echo is public (initiate returns it), so it is accepted only for declines and 3D failures.
 * 3. An approval (ProcReturnCode 00, TxnResult "Success", 3DStatus 1) settles only with a valid
 *    ResponseHash. An approval with only the echo is ignored, which fails closed.
 * 4. The amount must equal the snapshot recorded at initiate. A missing snapshot is never a match.
 *    An approval whose amount cannot be checked is ignored, so no real charge is mislabelled FAILED.
 * 5. Anything else that is authenticated is a decline and becomes FAILED.
 */
export function decidePayForOkCallback(input: {
  response: Record<string, unknown>;
  donationId: string;
  providerOrderId: string | null | undefined;
  snapshotPurchAmount: string | null | undefined;
  merchantPass: string | undefined;
}): PayForOkDecision {
  const { response, donationId, providerOrderId, snapshotPurchAmount, merchantPass } = input;
  const orderId = String(response.OrderId ?? response.orderId ?? "");
  const procReturnCode = String(response.ProcReturnCode ?? response.procReturnCode ?? "");
  const txnResult = String(response.TxnResult ?? response.txnResult ?? "");
  const threeDStatus = String(response["3DStatus"] ?? "");
  const purchAmount = String(response.PurchAmount ?? "");

  if (!orderId || (orderId !== donationId && (!providerOrderId || orderId !== providerOrderId))) {
    return { action: "ignore", reason: "unauthenticated" };
  }

  const responseHashOk = verifyPayForResponseHash(response, merchantPass);
  const echoOk = verifyPayForRequestEcho(response, merchantPass);
  if (!responseHashOk && !echoOk) return { action: "ignore", reason: "unauthenticated" };

  if (providerOrderId && orderId !== providerOrderId) return { action: "order_mismatch" };

  const approved =
    procReturnCode === "00" && txnResult.trim().toLowerCase() === "success" && threeDStatus === "1";
  if (!approved) {
    const message =
      String(response.ErrMsg ?? response.ErrorMessage ?? "").trim().slice(0, 300) ||
      (threeDStatus !== "1" ? `3D Secure not completed (3DStatus ${threeDStatus || "empty"})` : "Payment failed");
    return { action: "fail", message };
  }

  if (!responseHashOk) return { action: "ignore", reason: "unsigned_approval" };
  if (!snapshotPurchAmount || !purchAmount) return { action: "ignore", reason: "unverifiable_amount" };
  if (Number(purchAmount) !== Number(snapshotPurchAmount)) return { action: "fail", message: "Amount mismatch" };
  return { action: "settle" };
}

/** Minimal donation shape the state helpers need. `status` is a string so the helpers stay pure. */
export type DonationSettlementRow = { status: string; paidAt: Date | string | null | undefined };

/**
 * The status every new donation row is created with (donations POST, cart payment, retry clone).
 * Only the bank's approved OK callback may move it to PAID.
 */
export const INITIAL_DONATION_STATUS = "PENDING" as const;

/**
 * True when the bank has not approved the donation. Covers PENDING and the legacy shape
 * (status PAID with paidAt null) that rows created before PENDING existed still carry.
 * A FAILED row is not unsettled: it has been decided.
 */
export function isUnsettledDonation(row: DonationSettlementRow): boolean {
  if (row.paidAt) return false;
  return row.status !== "FAILED";
}

/**
 * Why `initiate` must refuse to send a donation to the bank, or null when it may proceed.
 * A settled donation is never charged again; a failed one needs a retry clone, not a re-post.
 */
export function initiateBlockReason(row: DonationSettlementRow): "ALREADY_PAID" | "FAILED" | null {
  if (row.paidAt) return "ALREADY_PAID";
  if (row.status === "FAILED") return "FAILED";
  return null;
}

/**
 * A retry clones a donation into a fresh row. Only a FAILED source may be cloned: a PENDING source
 * (or the legacy PAID + paidAt null shape) may still be approved by the bank, so cloning it could
 * charge the donor twice.
 */
export function canRetryDonation(source: DonationSettlementRow): { ok: true } | { ok: false; reason: "SETTLED" | "UNSETTLED" } {
  if (source.paidAt) return { ok: false, reason: "SETTLED" };
  if (source.status === "FAILED") return { ok: true };
  return { ok: false, reason: "UNSETTLED" };
}

