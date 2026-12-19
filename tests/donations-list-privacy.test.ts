import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { donationListSafeFields, PRIVATE_DONATION_LIST_KEYS } from "../lib/dashboard/donation-list-privacy";

const read = (p: string) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const route = read("app/api/donations/route.ts");

const row = {
  id: "d1", totalAmount: 11, currency: "USD", status: "PAID", paidAt: "2026-12-14", provider: "PAYFOR",
  providerOrderId: "o1", providerProcReturnCode: "00", providerErrorMessage: null, sourceChannel: "meta",
  // everything below must never reach a browser
  providerRaw: { ProcReturnCode: "00", AuthCode: "921485", TerminalID: "00619345" },
  cardDetails: { cardNumber: "4111111111111111", expiryDate: "1230", cvv: "123", cardholderName: "A B" },
  providerAuthCode: "921485", providerHostRefNum: "634113882345",
  attribution: { utm_source: "meta", fbclid: "abc", secret_internal_note: "leak-me" },
  conversionEventsSentAt: "2026-12-14", conversionFailedEventsSentAt: null,
};

test("a donor's own history carries nothing from the gateway", () => {
  const safe = donationListSafeFields(row) as Record<string, unknown>;
  for (const key of PRIVATE_DONATION_LIST_KEYS) assert.ok(!(key in safe), key);
  // and nothing of the card or the bank's references survives anywhere in the payload
  const text = JSON.stringify(safe);
  for (const leak of ["921485", "634113882345", "00619345", "4111111111111111", "leak-me"]) {
    assert.ok(!text.includes(leak), leak);
  }
});

test("what the table displays survives untouched", () => {
  const safe = donationListSafeFields(row) as Record<string, unknown>;
  for (const [k, v] of Object.entries({
    id: "d1", totalAmount: 11, currency: "USD", status: "PAID", provider: "PAYFOR",
    providerOrderId: "o1", providerProcReturnCode: "00", sourceChannel: "meta",
  })) assert.equal(safe[k], v, k);
});

test("revenue staff keep the source badge, through the allowlist", () => {
  const safe = donationListSafeFields(row, { revenueAuthorized: true }) as Record<string, unknown>;
  const attribution = safe.attribution as Record<string, string>;
  assert.equal(attribution.utm_source, "meta");
  assert.equal(attribution.fbclid, "abc");
  // a key the allowlist does not know is dropped, not passed through as stored
  assert.ok(!("secret_internal_note" in attribution));
  assert.equal(safe.conversionEventsSentAt, "2026-12-14");
  assert.equal(safe.conversionFailedEventsSentAt, null);
  // the raw gateway answer is still gone for staff
  assert.ok(!("providerRaw" in safe) && !("cardDetails" in safe));
});

test("an empty or odd attribution does not throw or leak", () => {
  for (const value of [null, undefined, "x", 7, []]) {
    const safe = donationListSafeFields({ ...row, attribution: value }, { revenueAuthorized: true }) as Record<string, unknown>;
    assert.equal(safe.attribution, null);
  }
});

test("the list route reads less and sends less", () => {
  const get = route.slice(route.indexOf("export async function GET"), route.indexOf("export async function POST"));
  assert.ok(get.includes("omit: {"));
  for (const field of ["cardDetails: true", "providerAuthCode: true", "providerHostRefNum: true"]) {
    assert.ok(get.includes(field), field);
  }
  assert.ok(get.includes("donationListSafeFields(donation, { revenueAuthorized: isAdmin })"));
  assert.ok(!/\.\.\.donation,/.test(get));
  // the 2D/3D label is derived before providerRaw is dropped
  assert.ok(get.includes("donationPaymentEvidence(donation).securityMode"));
});

test("the payment path was not touched", () => {
  const post = route.slice(route.indexOf("export async function POST"));
  assert.ok(!post.includes("donationListSafeFields"));
  assert.ok(!post.includes("omit: {"));
  // the guards the donation create still depends on
  assert.ok(post.includes("emergencyResponse"));
  assert.ok(post.includes("sanitizeDonationAttribution"));
});
