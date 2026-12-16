// Delete guard for donations: settled donations (paidAt set) must be refused with 409 DONATION_SETTLED.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { donationDeleteDecision, DONATION_SETTLED_MESSAGE } from "../lib/dashboard/donation-delete-guard";

test("a settled donation (paidAt set) is refused with 409 DONATION_SETTLED", () => {
  const d = donationDeleteDecision({ paidAt: new Date("2026-01-01T00:00:00Z") });
  assert.equal(d.allowed, false);
  if (!d.allowed) {
    assert.equal(d.httpStatus, 409);
    assert.equal(d.code, "DONATION_SETTLED");
    assert.equal(d.message, DONATION_SETTLED_MESSAGE);
  }
});

test("an ISO string settlement timestamp is also treated as settled", () => {
  assert.equal(donationDeleteDecision({ paidAt: "2026-01-01T00:00:00.000Z" }).allowed, false);
});

test("an unsettled donation (paidAt null or missing) remains deletable", () => {
  assert.deepEqual(donationDeleteDecision({ paidAt: null }), { allowed: true });
  assert.deepEqual(donationDeleteDecision({ paidAt: undefined }), { allowed: true });
});

test("the DELETE handler consults the guard before deleting and maps the refusal to 409", () => {
  const src = readFileSync(join(process.cwd(), "app/api/donations/[id]/route.ts"), "utf8");
  const del = src.slice(src.indexOf("export async function DELETE("), src.indexOf("// PATCH /api/donations/[id]"));
  assert.match(del, /donationDeleteDecision\(donation\)/);
  assert.match(del, /code: preDecision\.code/);
  assert.match(del, /status: preDecision\.httpStatus/);
  assert.match(del, /DonationSettledError/);
  assert.ok(del.indexOf("donationDeleteDecision(donation)") < del.indexOf("prisma.$transaction"));
});
