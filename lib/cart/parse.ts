/** Validation of a cart line coming from the browser (pure; no database). */
import { parseSuggestedShareCounts, resolveSharePriceOverride, FUNDRAISING_SHARES } from "../campaign/campaign-modes";

const OBJECT_ID = /^[a-f\d]{24}$/i;

/** Error code returned (HTTP 400) for an amount the donor cannot pay or that is malformed. */
export const INVALID_AMOUNT_CODE = "INVALID_AMOUNT";
/** Error code returned (HTTP 400) for a share count that is not a positive integer. */
export const INVALID_SHARE_COUNT_CODE = "INVALID_SHARE_COUNT";
/** Error code returned (HTTP 400) when a share line does not match the server-side share price. */
export const SHARE_AMOUNT_MISMATCH_CODE = "SHARE_AMOUNT_MISMATCH";

/** Sanity ceiling for one amount in the donor's currency. Not a campaign rule: the schema has no per-campaign bounds. */
export const MAX_LINE_AMOUNT = 1_000_000_000;
const MAX_SHARE_COUNT = 1_000_000;

/** Finite, > 0 number (JSON numbers or numeric strings). Used for USD values the server recomputes anyway. */
function finitePositive(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 && n <= MAX_LINE_AMOUNT ? n : null;
}

/**
 * An amount the donor can actually pay: finite, > 0 (or >= 0 when allowZero), at most MAX_LINE_AMOUNT,
 * and at most two decimal places (the gateway charges in cents). Returns null when invalid.
 */
export function parsePayableAmount(v: unknown, opts: { allowZero?: boolean } = {}): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isFinite(n) || n > MAX_LINE_AMOUNT) return null;
  if (opts.allowZero ? n < 0 : n <= 0) return null;
  if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return null;
  return n;
}

/** A share count is absent (null/undefined) or a positive integer up to MAX_SHARE_COUNT. */
export function isValidShareCount(v: unknown): boolean {
  if (v === undefined || v === null) return true;
  return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= MAX_SHARE_COUNT;
}

export type AmountProblem = { error: string; code: string };

/**
 * Pure check of the amounts in a donation or checkout request body, before any database work.
 * Returns the first problem, or null when every amount is payable.
 */
export function checkRequestAmounts(body: {
  items?: unknown;
  categoryItems?: unknown;
  teamSupport?: unknown;
}): AmountProblem | null {
  const amountMsg = "Each amount must be a finite positive number with at most two decimals";
  const lists: unknown[] = [];
  for (const key of ["items", "categoryItems"] as const) {
    const raw = body[key];
    if (raw === undefined || raw === null) continue;
    if (!Array.isArray(raw)) return { error: amountMsg, code: INVALID_AMOUNT_CODE };
    lists.push(...raw);
  }
  for (const line of lists) {
    const l = (line && typeof line === "object" ? line : {}) as { amount?: unknown; shareCount?: unknown };
    if (parsePayableAmount(l.amount) === null) return { error: amountMsg, code: INVALID_AMOUNT_CODE };
    if (!isValidShareCount(l.shareCount)) {
      return { error: "shareCount must be a positive integer", code: INVALID_SHARE_COUNT_CODE };
    }
  }
  const ts = body.teamSupport;
  if (ts !== undefined && ts !== null && parsePayableAmount(ts, { allowZero: true }) === null) {
    return { error: "teamSupport must be a finite non-negative number with at most two decimals", code: INVALID_AMOUNT_CODE };
  }
  return null;
}

/**
 * Pure check that a share line matches the campaign's share price. The client prices a share as
 * sharePriceUSD (converted to the donor's currency), or as a per-currency override in the campaign's
 * suggestedShareCounts.priceByCurrency. A small tolerance covers exchange-rate drift between the browser's
 * rates and the server's, and the client rounding the total to cents.
 */
export function checkSharePurchase(input: {
  amount: number;
  amountUSD: number;
  shareCount: number;
  currency: string;
  fundraisingMode: string | null | undefined;
  sharePriceUSD: number | null | undefined;
  suggestedShareCounts: unknown;
}): AmountProblem | null {
  const mismatch = { error: "Amount does not match the share price of this campaign", code: SHARE_AMOUNT_MISMATCH_CODE };
  if (!isValidShareCount(input.shareCount) || input.shareCount == null) {
    return { error: "shareCount must be a positive integer", code: INVALID_SHARE_COUNT_CODE };
  }
  if (input.fundraisingMode !== FUNDRAISING_SHARES) return mismatch;
  const override = resolveSharePriceOverride(parseSuggestedShareCounts(input.suggestedShareCounts), input.currency);
  if (override != null) {
    // The override is the absolute price in the donor's currency; the client rounds the total to cents.
    const expected = input.shareCount * override;
    return Math.abs(input.amount - expected) <= 0.01 ? null : mismatch;
  }
  const price = input.sharePriceUSD;
  if (price == null || !Number.isFinite(price) || price <= 0) return mismatch;
  const expectedUSD = input.shareCount * price;
  const tolerance = Math.max(0.01, expectedUSD * 0.01);
  return Math.abs(input.amountUSD - expectedUSD) <= tolerance ? null : mismatch;
}

export type CartLineInput = {
  campaignId?: string;
  categoryId?: string;
  amount: number;
  amountUSD: number;
  currency: string;
  shareCount?: number;
  label?: string;
};

/** Validates a line from the browser. Returns an error message or the clean line. */
export function parseCartLine(body: unknown): { error: string } | { line: CartLineInput } {
  const b = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const campaignId = typeof b.campaignId === "string" && OBJECT_ID.test(b.campaignId) ? b.campaignId : undefined;
  const categoryId = typeof b.categoryId === "string" && OBJECT_ID.test(b.categoryId) ? b.categoryId : undefined;
  if (!campaignId === !categoryId) return { error: "A cart line needs exactly one of campaignId or categoryId" };
  const amount = parsePayableAmount(b.amount);
  const amountUSD = finitePositive(b.amountUSD);
  const currency = typeof b.currency === "string" ? b.currency.trim().toUpperCase().slice(0, 5) : "";
  if (amount === null || amountUSD === null || !currency) return { error: "Valid amount, amountUSD and currency are required" };
  // 0 or absent means "not a share purchase"; anything else must be a finite, non-negative count.
  const sc = b.shareCount === undefined || b.shareCount === null ? 0 : Number(b.shareCount);
  if (!Number.isFinite(sc) || sc < 0 || sc > MAX_SHARE_COUNT) return { error: "shareCount must be a positive integer" };
  const label = typeof b.label === "string" ? b.label.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 140) : "";
  return {
    line: {
      ...(campaignId ? { campaignId } : { categoryId }),
      amount,
      amountUSD,
      currency,
      ...(sc > 0 ? { shareCount: Math.floor(sc) } : {}),
      ...(label ? { label } : {}),
    },
  };
}
