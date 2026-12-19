// Server-side amount checks for donations, the cart and checkout: positive, finite, payable, share price.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  INVALID_AMOUNT_CODE,
  INVALID_SHARE_COUNT_CODE,
  SHARE_AMOUNT_MISMATCH_CODE,
  checkRequestAmounts,
  checkSharePurchase,
  parseCartLine,
  parsePayableAmount,
} from "../lib/cart/parse";

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");
const ID = "6b06b1ac01941fc8234d5fa8";

test("parsePayableAmount accepts finite positive amounts with at most two decimals", () => {
  assert.equal(parsePayableAmount(10), 10);
  assert.equal(parsePayableAmount("12.5"), 12.5);
  assert.equal(parsePayableAmount(0.01), 0.01);
  assert.equal(parsePayableAmount(0), null);
  assert.equal(parsePayableAmount(-5), null);
  assert.equal(parsePayableAmount(NaN), null);
  assert.equal(parsePayableAmount(Infinity), null);
  assert.equal(parsePayableAmount("Infinity"), null);
  assert.equal(parsePayableAmount(""), null);
  assert.equal(parsePayableAmount("abc"), null);
  assert.equal(parsePayableAmount(undefined), null);
  assert.equal(parsePayableAmount(1.005), null, "three decimals cannot be charged in cents");
  assert.equal(parsePayableAmount(1e10), null, "above the sanity ceiling");
  assert.equal(parsePayableAmount(0, { allowZero: true }), 0);
  assert.equal(parsePayableAmount(-1, { allowZero: true }), null);
});

test("JSON 1e400 arrives as Infinity and is rejected", () => {
  const body = JSON.parse('{"items":[{"campaignId":"' + ID + '","amount":1e400}]}');
  assert.equal(body.items[0].amount, Infinity);
  assert.equal(parsePayableAmount(body.items[0].amount), null);
  const problem = checkRequestAmounts(body);
  assert.ok(problem);
  assert.equal(problem.code, INVALID_AMOUNT_CODE);
});

test("checkRequestAmounts refuses zero, negative, NaN, Infinity lines and bad teamSupport", () => {
  for (const amount of [0, -10, NaN, Infinity, "x"]) {
    const p = checkRequestAmounts({ items: [{ campaignId: ID, amount }] });
    assert.ok(p, `amount ${String(amount)} must be refused`);
    assert.equal(p.code, INVALID_AMOUNT_CODE);
  }
  const cat = checkRequestAmounts({ categoryItems: [{ categoryId: ID, amount: -1 }] });
  assert.equal(cat?.code, INVALID_AMOUNT_CODE);
  assert.equal(checkRequestAmounts({ items: [{ campaignId: ID, amount: 5 }], teamSupport: -1 })?.code, INVALID_AMOUNT_CODE);
  assert.equal(checkRequestAmounts({ items: [{ campaignId: ID, amount: 5 }], teamSupport: Infinity })?.code, INVALID_AMOUNT_CODE);
  assert.equal(checkRequestAmounts({ items: "not an array", teamSupport: 0 })?.code, INVALID_AMOUNT_CODE);
});

test("checkRequestAmounts refuses a non-positive-integer shareCount and accepts valid bodies", () => {
  for (const shareCount of [0, -1, 1.5, Infinity]) {
    assert.equal(checkRequestAmounts({ items: [{ campaignId: ID, amount: 50, shareCount }] })?.code, INVALID_SHARE_COUNT_CODE);
  }
  assert.equal(checkRequestAmounts({ items: [{ campaignId: ID, amount: 50, shareCount: 2 }], teamSupport: 3.25 }), null);
  assert.equal(checkRequestAmounts({ items: [{ campaignId: ID, amount: 50 }], categoryItems: [{ categoryId: ID, amount: 10 }] }), null);
});

const sharesCampaign = { fundraisingMode: "SHARES", sharePriceUSD: 50, suggestedShareCounts: null };

test("share line must match shareCount x share price (USD path)", () => {
  const base = { currency: "USD", ...sharesCampaign, shareCount: 3 };
  assert.equal(checkSharePurchase({ ...base, amount: 150, amountUSD: 150 }), null);
  const low = checkSharePurchase({ ...base, amount: 1, amountUSD: 1 });
  assert.equal(low?.code, SHARE_AMOUNT_MISMATCH_CODE, "paying 1 for 3 shares at 50 is refused");
  assert.equal(checkSharePurchase({ ...base, amount: 100, amountUSD: 100 })?.code, SHARE_AMOUNT_MISMATCH_CODE);
  assert.equal(checkSharePurchase({ ...base, amount: 150, amountUSD: 150, shareCount: 2 })?.code, SHARE_AMOUNT_MISMATCH_CODE);
});

test("share line tolerates small FX drift but not a real mismatch", () => {
  const base = { currency: "EUR", fundraisingMode: "SHARES", sharePriceUSD: 100, suggestedShareCounts: null, shareCount: 2 };
  assert.equal(checkSharePurchase({ ...base, amount: 190, amountUSD: 200.5 }), null, "0.25% drift is accepted");
  assert.equal(checkSharePurchase({ ...base, amount: 190, amountUSD: 190 })?.code, SHARE_AMOUNT_MISMATCH_CODE, "5% off is refused");
});

test("share line priced by a per-currency override is checked in that currency", () => {
  const suggestedShareCounts = { counts: [1, 2], priceByCurrency: { TRY: 1500 } };
  const base = { fundraisingMode: "SHARES", sharePriceUSD: 50, suggestedShareCounts, shareCount: 2, amountUSD: 0 };
  assert.equal(checkSharePurchase({ ...base, currency: "TRY", amount: 3000 }), null);
  assert.equal(checkSharePurchase({ ...base, currency: "TRY", amount: 3000.005 }), null, "half-cent rounding allowed");
  assert.equal(checkSharePurchase({ ...base, currency: "TRY", amount: 100 })?.code, SHARE_AMOUNT_MISMATCH_CODE);
});

test("share line is refused for a campaign that does not sell shares, or with a bad share count", () => {
  const base = { currency: "USD", amount: 50, amountUSD: 50, shareCount: 1, sharePriceUSD: 50, suggestedShareCounts: null };
  assert.equal(checkSharePurchase({ ...base, fundraisingMode: "AMOUNT" })?.code, SHARE_AMOUNT_MISMATCH_CODE);
  assert.equal(checkSharePurchase({ ...base, fundraisingMode: "SHARES", sharePriceUSD: null })?.code, SHARE_AMOUNT_MISMATCH_CODE);
  assert.equal(checkSharePurchase({ ...base, fundraisingMode: "SHARES", shareCount: 0 })?.code, INVALID_SHARE_COUNT_CODE);
});

test("cart line rejects non-finite and non-positive amounts with the existing message", () => {
  const ok = { campaignId: ID, amount: 50, amountUSD: 50, currency: "USD" };
  assert.ok("line" in parseCartLine(ok));
  for (const amount of [Infinity, NaN, 0, -3, "Infinity"]) {
    const r = parseCartLine({ ...ok, amount });
    assert.ok("error" in r, `amount ${String(amount)} must be refused`);
  }
  assert.ok("error" in parseCartLine({ ...ok, amountUSD: Infinity }));
  assert.ok("error" in parseCartLine({ ...ok, amountUSD: -1 }));
  assert.ok("error" in parseCartLine({ ...ok, shareCount: Infinity }));
  assert.ok("error" in parseCartLine({ ...ok, shareCount: -2 }));
});

test("routes call the amount checks and the retry clone never sets paidAt", () => {
  const donations = read("app/api/donations/route.ts");
  assert.match(donations, /checkRequestAmounts\(\{ items, categoryItems, teamSupport \}\)/);
  assert.match(donations, /checkSharePurchase\(\{/);
  const cart = read("app/api/cart/payment/route.ts");
  assert.match(cart, /checkRequestAmounts\(\{ items, teamSupport \}\)/);
  assert.match(cart, /checkSharePurchase\(\{/);
  const retry = read("app/api/donations/[id]/retry/route.ts");
  const createBlock = retry.slice(retry.indexOf("const clone = await prisma.donation.create"), retry.indexOf("if (session) {"));
  assert.ok(createBlock.length > 0);
  assert.doesNotMatch(createBlock, /paidAt/);
  assert.match(retry, /parsePayableAmount\(a\) === null/);
});
