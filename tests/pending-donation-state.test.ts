// PENDING donation state: creation, settlement and retry decisions.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  INITIAL_DONATION_STATUS,
  canRetryDonation,
  initiateBlockReason,
  isUnsettledDonation,
} from "../lib/payfor";

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");
const when = new Date("2026-12-01T10:00:00Z");

test("a new donation starts PENDING and is unsettled", () => {
  assert.equal(INITIAL_DONATION_STATUS, "PENDING");
  assert.equal(isUnsettledDonation({ status: INITIAL_DONATION_STATUS, paidAt: null }), true);
});

test("a settled PAID row is never unsettled, even if status says PAID", () => {
  assert.equal(isUnsettledDonation({ status: "PAID", paidAt: when }), false);
});

test("legacy PAID with paidAt null is still treated as unsettled", () => {
  assert.equal(isUnsettledDonation({ status: "PAID", paidAt: null }), true);
  assert.equal(isUnsettledDonation({ status: "PAID", paidAt: undefined }), true);
});

test("a FAILED row is decided, not unsettled", () => {
  assert.equal(isUnsettledDonation({ status: "FAILED", paidAt: null }), false);
});

test("initiate blocks settled and failed donations, allows a pending one", () => {
  assert.equal(initiateBlockReason({ status: "PAID", paidAt: when }), "ALREADY_PAID");
  assert.equal(initiateBlockReason({ status: "FAILED", paidAt: null }), "FAILED");
  assert.equal(initiateBlockReason({ status: "PENDING", paidAt: null }), null);
  assert.equal(initiateBlockReason({ status: "PAID", paidAt: null }), null);
});

test("retry refuses a PENDING source", () => {
  assert.deepEqual(canRetryDonation({ status: "PENDING", paidAt: null }), { ok: false, reason: "UNSETTLED" });
});

test("retry refuses a legacy PAID + null-paidAt source (could still be approved)", () => {
  assert.deepEqual(canRetryDonation({ status: "PAID", paidAt: null }), { ok: false, reason: "UNSETTLED" });
});

test("retry refuses a settled source", () => {
  assert.deepEqual(canRetryDonation({ status: "PAID", paidAt: when }), { ok: false, reason: "SETTLED" });
  assert.deepEqual(canRetryDonation({ status: "PENDING", paidAt: when }), { ok: false, reason: "SETTLED" });
});

test("retry allows only a FAILED source", () => {
  assert.deepEqual(canRetryDonation({ status: "FAILED", paidAt: null }), { ok: true });
});

test("donation and cart creation write PENDING, never PAID, with no paidAt", () => {
  for (const p of ["app/api/donations/route.ts", "app/api/cart/payment/route.ts"]) {
    const s = read(p);
    assert.match(s, /status: INITIAL_DONATION_STATUS,/, p);
    assert.doesNotMatch(s, /status: "PAID",\n\s+locale/, p);
  }
});

test("retry clone uses the PENDING status and the shared refusal", () => {
  const s = read("app/api/donations/[id]/retry/route.ts");
  assert.match(s, /canRetryDonation\(source\)/);
  assert.match(s, /status: INITIAL_DONATION_STATUS,/);
  assert.doesNotMatch(s, /status: "PAID"/);
  // The retry refusal must run before the clone is created.
  assert.ok(s.indexOf("canRetryDonation(source)") < s.indexOf("prisma.donation.create"));
});
