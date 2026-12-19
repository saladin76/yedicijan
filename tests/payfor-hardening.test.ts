import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mergePayForProviderRaw, payForCallbackLocale, payForErrorMessage, redactPayForResponse } from "../lib/payfor";

const read = (p: string) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const initiate = read("app/api/payfor/3dpay/initiate/route.ts");
const ok = read("app/api/payfor/3dpay/ok/route.ts");
const fail = read("app/api/payfor/3dpay/fail/route.ts");

test("bank response is redacted before logging", () => {
  const safe = redactPayForResponse({ OrderId: "abc", Pan: "4111111111111111", Cvv2: "123", Expiry: "1230", ResponseHash: "abcdefgh", UserPass: "secret12", ProcReturnCode: "00", PurchAmount: "10.00" });
  assert.equal(safe.OrderId, "abc");
  assert.equal(safe.ProcReturnCode, "00");
  assert.equal(safe.PurchAmount, "10.00");
  assert.equal(safe.Pan, "***1111");
  assert.equal(safe.Cvv2, "***");
  assert.equal(safe.Expiry, "***");
  assert.equal(safe.ResponseHash, "***efgh");
  assert.equal(safe.UserPass, "***et12");
});

test("the request snapshot survives the bank's answer", () => {
  const merged = mergePayForProviderRaw({ payforRequest: { purchAmount: "10.00" } }, { ProcReturnCode: "00" });
  assert.deepEqual(merged, { payforRequest: { purchAmount: "10.00" }, payforResponse: { ProcReturnCode: "00" } });
  assert.deepEqual(mergePayForProviderRaw(null, { a: 1 }), { payforResponse: { a: 1 } });
  assert.deepEqual(mergePayForProviderRaw([1], { a: 1 }), { payforResponse: { a: 1 } });
});

test("decline reason and callback locale", () => {
  assert.equal(payForErrorMessage({ ErrMsg: " Limit yetersiz " }), "Limit yetersiz");
  assert.equal(payForErrorMessage({ ErrorMessage: "x".repeat(400) }).length, 300);
  assert.equal(payForErrorMessage({}), "");
  assert.equal(payForCallbackLocale("AR"), "ar");
  assert.equal(payForCallbackLocale("../admin"), "en");
  assert.equal(payForCallbackLocale(null), "en");
});

test("initiate never logs the merchant password or a card number, and refuses a paid donation", () => {
  assert.ok(!initiate.includes("hashInput"));
  assert.ok(!/console\.log\([^)]*merchantPass/.test(initiate.replace(/\n/g, " ")));
  assert.ok(!initiate.includes("...formFields,\n      UserPass"));
  assert.ok(initiate.includes('code: "ALREADY_PAID"'));
  // A new donation is created with status "PAID" and no paidAt: only paidAt may block it.
  assert.ok(initiate.includes("if (donation.paidAt) {"));
  assert.ok(!/status === "PAID"/.test(initiate));
  assert.ok(initiate.indexOf("ALREADY_PAID") < initiate.indexOf("prisma.donation.update"));
  // Yedicihan's own rules stay: emergency switch and gateway routing.
  assert.ok(initiate.includes("emergencyResponse(req)"));
  assert.ok(initiate.includes("resolveGateway("));
});

test("callbacks: redacted logs, merged raw, 303 redirects, work finished after the response", () => {
  for (const src of [ok, fail]) {
    assert.ok(src.includes("redactPayForResponse(raw)"));
    assert.ok(!src.includes("JSON.stringify(raw,"));
    assert.ok(src.includes("NextResponse.redirect(url, 303)"));
    assert.equal(src.split("NextResponse.redirect(").length - 1, 1);
    assert.ok(src.includes("mergePayForProviderRaw(donation.providerRaw, raw)"));
    assert.ok(!/void (dispatch|send)/.test(src));
    assert.ok(src.includes("after("));
  }
  // Settlement rule unchanged: full 3D, bank approval, same amount.
  assert.ok(ok.includes("decidePayForOkCallback({"));
  assert.ok(ok.includes("const genuine = decision.action !== \"ignore\";"));
  assert.ok(!ok.includes("ResponseHash did not verify; donation left unconfirmed") && !ok.includes("accepted on the request echo"));
  assert.ok(fail.includes("donation.paidAt === null"));
});

test("card form hides the fields from session recorders and masks the CVV preview", () => {
  const form = read("components/PayForCardForm.tsx");
  assert.ok(form.includes('data-clarity-mask="True"') && form.includes('data-cs-mask=""'));
  assert.ok(form.includes('cvc={"•".repeat(cardDetails.cvv.length)}'));
});
