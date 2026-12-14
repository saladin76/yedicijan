import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decidePayForOkCallback, payForHash, payForResponseHash } from "../lib/payfor";

const PASS = "merchant-pass-fixture";
const ID = "6af674e2d1cd34cbb9de7d1a";
const MBR = "5";
const MERCHANT = "1000001";

/** Builds a bank callback the way the bank signs it: ResponseHash over MerchantID, pass, OrderId, AuthCode, ProcReturnCode, ResponseRnd. */
function approval(over: Record<string, string> = {}, { signed = true }: { signed?: boolean } = {}) {
  const f: Record<string, string> = {
    MerchantID: MERCHANT, OrderId: ID, AuthCode: "123456", ProcReturnCode: "00", ResponseRnd: "rnd-resp-1",
    TxnResult: "Success", "3DStatus": "1", PurchAmount: "250.00", ...over,
  };
  if (signed) f.ResponseHash = payForResponseHash(f, PASS);
  return f;
}

/** The request echo the bank returns with every callback (public, returned by initiate). */
function withEcho(f: Record<string, string>, over: Record<string, string> = {}) {
  const fields = {
    MbrId: MBR, OkUrl: `https://www.example.org/api/payfor/3dpay/ok?donationId=${ID}&locale=ar`,
    FailUrl: `https://www.example.org/api/payfor/3dpay/fail?donationId=${ID}&locale=ar`,
    TxnType: "Auth", InstallmentCount: "0", Rnd: "1763460000000", ...over,
  };
  const Hash = payForHash({
    mbrId: fields.MbrId, orderId: f.OrderId, purchAmount: f.PurchAmount, okUrl: fields.OkUrl, failUrl: fields.FailUrl,
    txnType: fields.TxnType, installmentCount: fields.InstallmentCount, rnd: fields.Rnd, merchantPass: PASS,
  });
  return { ...f, ...fields, Hash };
}

const decide = (response: Record<string, string>, over: { snapshot?: string | null; providerOrderId?: string | null; pass?: string | undefined } = {}) =>
  decidePayForOkCallback({
    response,
    donationId: ID,
    providerOrderId: over.providerOrderId === undefined ? ID : over.providerOrderId,
    snapshotPurchAmount: over.snapshot === undefined ? "250.00" : over.snapshot,
    merchantPass: "pass" in over ? over.pass : PASS,
  });

test("a valid bank-signed approval settles", () => {
  assert.deepEqual(decide(approval()), { action: "settle" });
});

test("forged approval: the request echo alone, with no ResponseHash, does not settle", () => {
  const forged = withEcho({ ...approval({}, { signed: false }) });
  assert.deepEqual(decide(forged), { action: "ignore", reason: "unsigned_approval" });
});

test("forged approval: a ResponseHash that does not verify does not settle", () => {
  assert.deepEqual(decide({ ...approval(), ResponseHash: "AAAAAAAAAAAAAAAAAAAAAAAAAAA=" }), { action: "ignore", reason: "unauthenticated" });
  // With the request echo present but the ResponseHash invalid, the approval is still not settled.
  const echoWithBadHash = { ...withEcho(approval()), ResponseHash: "AAAAAAAAAAAAAAAAAAAAAAAAAAA=" };
  assert.deepEqual(decide(echoWithBadHash), { action: "ignore", reason: "unsigned_approval" });
  assert.deepEqual(decide({ ...approval(), ResponseHash: "" }), { action: "ignore", reason: "unauthenticated" });
});

test("forged approval: a ResponseHash computed without the merchant password does not settle", () => {
  const bogus = approval({}, { signed: false });
  bogus.ResponseHash = payForResponseHash(bogus, "guessed-password");
  assert.equal(decide(bogus).action, "ignore");
});

test("a ResponseHash from a different order is not reusable here (OrderId is signed)", () => {
  const other = approval({ OrderId: "6af674e2d1cd34cbb9de7d1b" });
  const replayed = { ...approval(), OrderId: "6af674e2d1cd34cbb9de7d1b" };
  assert.equal(decide(other, { providerOrderId: ID }).action, "ignore");
  assert.deepEqual(decide(replayed, { providerOrderId: ID }), { action: "ignore", reason: "unauthenticated" });
});

test("missing OrderId or unlinked OrderId: ignored before anything else", () => {
  assert.deepEqual(decide({ ...approval(), OrderId: "" }), { action: "ignore", reason: "unauthenticated" });
  assert.deepEqual(decide({ ...approval(), OrderId: "someone-else" }), { action: "ignore", reason: "unauthenticated" });
});

test("approval fails closed when the amount snapshot is missing", () => {
  assert.deepEqual(decide(approval(), { snapshot: null }), { action: "ignore", reason: "unverifiable_amount" });
  assert.deepEqual(decide(approval(), { snapshot: "" }), { action: "ignore", reason: "unverifiable_amount" });
});

test("approval with a different amount is a failure, never a settlement", () => {
  const r = decide(approval({ PurchAmount: "1.00" }));
  assert.equal(r.action, "fail");
});

test("approval without 3DStatus 1 or without TxnResult Success is not a settlement", () => {
  // ProcReturnCode and TxnResult are signed by the bank, so the signed approval still counts as failed here.
  const halfThreeD = decide(approval({ "3DStatus": "2" }));
  assert.equal(halfThreeD.action, "fail");
  const notSuccess = decide(approval({ TxnResult: "Declined" }));
  assert.equal(notSuccess.action, "fail");
});

test("a signed decline is a failure, and its message is the bank's", () => {
  const d = decide(approval({ ProcReturnCode: "05", TxnResult: "Declined", ErrMsg: " Limit yetersiz " }));
  assert.deepEqual(d, { action: "fail", message: "Limit yetersiz" });
});

test("an echo-only 3D-stage failure is treated as a failure (not an approval)", () => {
  const v034 = withEcho({ OrderId: ID, PurchAmount: "250.00", ProcReturnCode: "V034", TxnResult: "", "3DStatus": "" });
  const d = decide(v034);
  assert.equal(d.action, "fail");
});

test("an OrderId linked to a different provider order is an order mismatch", () => {
  assert.deepEqual(decide(approval({ OrderId: ID }), { providerOrderId: "other-provider-order" }), { action: "order_mismatch" });
});

test("wrong merchant password: nothing is authenticated", () => {
  assert.deepEqual(decide(approval(), { pass: "wrong" }), { action: "ignore", reason: "unauthenticated" });
  assert.deepEqual(decide(approval(), { pass: undefined as unknown as string }), { action: "ignore", reason: "unauthenticated" });
});

test("replay: the same signed approval settles once, a second delivery is not a settlement path", () => {
  // The route applies the decision inside a transaction behind `updateMany where paidAt: null`.
  // A replay decides "settle" again, so the database guard is what prevents the second credit.
  const replay = approval();
  assert.deepEqual(decide(replay), { action: "settle" });
  const route = readFileSync("app/api/payfor/3dpay/ok/route.ts", "utf8");
  assert.match(route, /where: \{ id: donation\.id, paidAt: null \},\n\s+data: \{\n\s+status: "PAID"/);
  const guard = route.indexOf("if (settled.count !== 1) return { ok: true as const };");
  assert.ok(guard > 0 && guard < route.indexOf("campaign.update"), "increments run only after the single-row guard");
  assert.ok(route.indexOf("if (donation.paidAt !== null) return { ok: true as const };") < route.indexOf("decidePayForOkCallback({"));
});
