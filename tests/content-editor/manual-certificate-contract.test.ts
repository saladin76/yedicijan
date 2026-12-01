import assert from "node:assert/strict";
import test from "node:test";
import { manualCertificateInput, manualCertificatePreviewInput } from "../../lib/certificates/manual-input";
import { MANUAL_DOCUMENT_TEXT, MANUAL_DOCUMENT_TEMPLATE, manualDocumentTemplate } from "../../lib/certificates/manual-copy";
import { SUPPORTED_LOCALES } from "../../lib/locales";
import { buildStandardMetaComponents } from "../../lib/communication/meta-template-components";
import { buildMetaComponents } from "../../lib/communication/providers/meta-whatsapp/parameters";

// Ported from Minber al-Aqsa (tests/integration-settings/manual-certificate-contract.test.ts), adapted
// (runs under tsx in tests/content-editor: its provider-schema imports use the @/ alias) to
// Yedicihan: no waqf share / metre kinds, no PayPal, Yedicihan's 8 languages and its own template name.

const input = { kind: "THANKS", locale: "tr", donorName: "Sample Donor", email: "recipient@example.test", phone: "00905321234567", issueDate: "2026-10-29" };
test("manual certificate validation normalizes international recipients and preserves selected language", () => {
  const parsed = manualCertificateInput.parse(input);
  assert.equal(parsed.locale, "tr"); assert.equal(parsed.phone, "+905321234567"); assert.equal(parsed.email, "recipient@example.test");
  for (const change of [{ donorName: "" }, { locale: "invalid" }, { locale: "ur" }, { email: "invalid" }, { phone: "05321234567" }, { issueDate: "2026-02-30" }, { currency: "<script>" }, { kind: "SHARE", amount: 20 }, { kind: "METER", amount: 20 }]) assert.equal(manualCertificateInput.safeParse({ ...input, ...change }).success, false);
});
test("a manual financial receipt requires a positive amount, stated purpose and explicit funds-received attestation", () => {
  const valid = { ...input, kind: "RECEIPT", amount: 20, projectTitle: "Winter relief", received: true };
  assert.equal(manualCertificateInput.safeParse(valid).success, true);
  for (const change of [{ amount: 0 }, { received: false }, { projectTitle: "" }, { paymentMethod: "PAYPAL" }]) assert.equal(manualCertificateInput.safeParse({ ...valid, ...change }).success, false);
});
test("an unissued receipt can be previewed before funds confirmation, while issuance and invalid receipt data remain rejected", () => {
  const draft = { ...input, kind: "RECEIPT", amount: 1, currency: "TRY", projectTitle: "Preview only", received: false };
  assert.equal(manualCertificatePreviewInput.safeParse(draft).success, true);
  assert.equal(manualCertificateInput.safeParse(draft).success, false);
  assert.equal(manualCertificateInput.safeParse({ ...draft, received: true }).success, true);
  for (const change of [{ amount: 0 }, { projectTitle: "" }]) assert.equal(manualCertificatePreviewInput.safeParse({ ...draft, ...change }).success, false);
});
test("the document-delivery WhatsApp template is Yedicihan's own", () => {
  assert.equal(MANUAL_DOCUMENT_TEMPLATE, "yc_document_delivery_v1");
  assert.deepEqual(Object.keys(MANUAL_DOCUMENT_TEXT).sort(), [...SUPPORTED_LOCALES].sort());
});
for (const locale of SUPPORTED_LOCALES) test(`${locale}: manual-document WhatsApp copy accepts the actual provider schema and exact same five fields`, () => {
  const body = manualDocumentTemplate(locale);
  assert.ok(body.length <= 1024); assert.ok(body.includes(MANUAL_DOCUMENT_TEXT[locale][0]) && body.includes(MANUAL_DOCUMENT_TEXT[locale][2]));
  assert.doesNotMatch(body, /Minber|منبر|Minbar|Aksa|الأقصى/i);
  const canonical = buildStandardMetaComponents({ body: manualDocumentTemplate("ar"), header: { type: "NONE" }, headerText: "", footerText: "", buttons: [] });
  const translated = buildStandardMetaComponents({ body, header: { type: "NONE" }, headerText: "", footerText: "", buttons: [] });
  const scopedNames = Object.fromEntries(canonical.bindings.map(row => [`${row.scope}.${row.position}`, row.key]));
  const values = { "document.title": "Document", "document.recipientName": "Recipient", "document.serial": "YC-MAN-2026-000001", "document.date": "2026-10-29", "document.url": "https://www.yedicihan.org/api/certificates/issued/111111111111111111111111?token=fixture" };
  assert.equal(canonical.bindings.length, 5);
  assert.equal(buildMetaComponents({ componentsSchema: translated.components, values, positionalNames: canonical.bindings.map(row => row.key), scopedNames }).ok, true);
});
test.skip("a saved card needs a fresh security code but no plaintext PAN/expiry in the new checkout", () => {
  // Minber's checkout validation (lib/minbar/checkout-validation): payment code, not ported (Rule 2).
});
test.skip("authentication-attempt is explained as verification rather than an unknown decline", () => {
  // Minber's lib/donations/authentication-recovery: payment code, not ported (Rule 2).
});
