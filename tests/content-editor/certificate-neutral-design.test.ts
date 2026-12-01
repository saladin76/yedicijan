import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SUPPORTED_LOCALES } from "../../lib/locales";
import { CERTIFICATE_TEXTS } from "../../lib/certificates/copy-texts";
import {
  RECEIPT_FIELDS, RECEIPT_LITERAL_DEFAULTS, RECEIPT_ORG_DEFAULTS, THANKS_FIELDS,
  defaultReceiptCopy, defaultThanksCopy, isSafeArtworkUrl, resolveArtwork, resolveThanksCopy, sanitizeCopyOverrides,
} from "../../lib/certificates/copy-defaults";
import ThanksCertificate from "../../components/minbar/certificates/ThanksCertificate";
import ThanksCertificatePortrait from "../../components/minbar/certificates/ThanksCertificatePortrait";
import ReceiptSheet from "../../components/minbar/certificates/ReceiptSheet";

// Replaces Minber al-Aqsa's design/wording assertions (receipt-turkish-wording, verse rendering) with
// checks for the owner's decision of 2026-11-30: a neutral Yedicihan design, no Minber texts or artwork.

const MINBER = /minber|minbar|minbaralaksa|منبر|الأقصى|aksa|aqsa|8900363807|Haseki|Fatih|cert-seal|waqf-director|dome|D39A27|A93428/i;

test("every site language has the full built-in wording, and none of it is Minber's", () => {
  assert.deepEqual(Object.keys(CERTIFICATE_TEXTS).sort(), [...SUPPORTED_LOCALES].sort());
  for (const locale of SUPPORTED_LOCALES) {
    const thanks = defaultThanksCopy(locale), receipt = defaultReceiptCopy(locale);
    for (const f of THANKS_FIELDS) if (f.name !== "motto") assert.ok(thanks[f.name].trim(), `${locale} thanks.${f.name}`);
    for (const f of RECEIPT_FIELDS) assert.ok(receipt[f.name].trim(), `${locale} receipt.${f.name}`);
    assert.doesNotMatch(JSON.stringify(CERTIFICATE_TEXTS[locale]), MINBER, locale);
  }
  assert.equal(defaultThanksCopy("ar").orgName, "الهيئة الدولية للإغاثة الإنسانية");
  assert.equal(defaultThanksCopy("tr").orgName, "Yedicihan Derneği");
  assert.doesNotMatch(JSON.stringify(RECEIPT_ORG_DEFAULTS), MINBER);
  assert.equal(RECEIPT_ORG_DEFAULTS.taxNo, "", "no tax number is invented");
});

test("the receipt's Latin subtitle is stored in capitals, so Turkish casing never turns i into İ", () => {
  assert.equal(RECEIPT_LITERAL_DEFAULTS.docTitleLatin, "BAĞIŞ MAKBUZU / DONATION RECEIPT");
});

test("dashboard overrides win, empty overrides fall back, and waqf sections are dropped", () => {
  const copy = resolveThanksCopy({}, { title: "Custom", body: "  " }, "en");
  assert.equal(copy.title, "Custom");
  assert.equal(copy.body, CERTIFICATE_TEXTS.en.thanks.body);
  const clean = sanitizeCopyOverrides({ thanks: { en: { title: " T ", bogus: "x" } }, waqf: { en: { legalText: "x" } }, receiptOrg: { taxNo: "123" }, artwork: { sealUrl: "javascript:alert(1)", signatureUrl: "/certificates/sign.png" } });
  assert.deepEqual(clean, { thanks: { en: { title: "T" } }, receiptOrg: { taxNo: "123" }, artwork: { signatureUrl: "/certificates/sign.png" } });
});

test("seal / signature artwork accepts only https URLs and same-site paths, and is empty by default", () => {
  assert.deepEqual(resolveArtwork(undefined), { sealUrl: "", signatureUrl: "" });
  for (const ok of ["https://cdn.example.test/seal.png", "/certificates/seal.png"]) assert.equal(isSafeArtworkUrl(ok), true, ok);
  for (const bad of ["http://x.test/a.png", "//evil.test/a.png", "data:image/png;base64,AA", "javascript:alert(1)", "/a\" onerror=\"x"]) assert.equal(isSafeArtworkUrl(bad), false, bad);
});

test("the sheets use Yedicihan's logo and print no seal or signature until the owner supplies them", () => {
  for (const locale of SUPPORTED_LOCALES) {
    const dir = locale === "ar" ? "rtl" : "ltr";
    const thanks = renderToStaticMarkup(createElement(ThanksCertificate, { donorName: "Donor", copy: defaultThanksCopy(locale), dir, assetBase: "https://www.yedicihan.org" }));
    const portrait = renderToStaticMarkup(createElement(ThanksCertificatePortrait, { donorName: "Donor", copy: defaultThanksCopy(locale), dir, assetBase: "https://www.yedicihan.org" }));
    const receipt = renderToStaticMarkup(createElement(ReceiptSheet, { copy: defaultReceiptCopy(locale), org: RECEIPT_ORG_DEFAULTS, receiptNo: "YC-RCP-2026-000001", issueDate: "29.10.2026", payMethod: "Card", payStatus: "Paid", donorName: "Donor", donorContact: "d@example.test", lines: [{ title: "Water", kind: "Project", amount: "$10" }], totalAmount: "$10", verifyCode: "ABC-0001", copyOf: "1 / 2", pairNote: "", dir, assetBase: "https://www.yedicihan.org" }));
    for (const html of [thanks, portrait, receipt]) {
      assert.ok(html.includes("https://www.yedicihan.org/yedicijan_logo.png"), locale);
      assert.equal((html.match(/<img /g) ?? []).length, 1, `${locale}: only the logo`);
      assert.ok(html.includes('data-slot="seal-signature"'), `${locale}: the marked slot exists`);
      assert.doesNotMatch(html, MINBER, locale);
    }
  }
  const withArtwork = renderToStaticMarkup(createElement(ThanksCertificate, { donorName: "D", copy: defaultThanksCopy("en"), dir: "ltr", assetBase: "https://www.yedicihan.org", sealUrl: "/certificates/seal.png", signatureUrl: "https://cdn.example.test/sign.png" }));
  assert.ok(withArtwork.includes("https://www.yedicihan.org/certificates/seal.png") && withArtwork.includes("https://cdn.example.test/sign.png"));
});

test("no ported certificate file carries Minber's name, domain or artwork paths", () => {
  const files = [
    ...readdirSync("lib/certificates").map((f) => join("lib/certificates", f)),
    ...readdirSync("components/minbar/certificates").map((f) => join("components/minbar/certificates", f)),
    "components/dashboard/certificates/ManualCertificatePanel.tsx",
  ];
  for (const file of files) {
    const source = readFileSync(file, "utf8").replace(/Minber al-Aqsa/g, "").replace(/Minber's/g, "").replace(/\bMinber\b/g, "");
    assert.doesNotMatch(source, /minberiaksa|minbaralaksa|منبر|\/minbar\/assets|mia_|MIA-/i, file);
  }
});
