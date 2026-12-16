import assert from "node:assert/strict";
import test from "node:test";
import { whatsappRichText } from "../../lib/communication/whatsapp-rich-text";

test("message text is read as WhatsApp shows it, and only web links become links", () => {
  assert.deepEqual(whatsappRichText("⚠️ *لم تكتمل عملية تبرعك*\nشكرًا"), [{ text: "⚠️ " }, { text: "لم تكتمل عملية تبرعك", bold: true }, { text: "\nشكرًا" }]);
  assert.deepEqual(whatsappRichText("_مائل_ و ~مشطوب~ و ```كود```"), [{ text: "مائل", italic: true }, { text: " و " }, { text: "مشطوب", strike: true }, { text: " و " }, { text: "كود", mono: true }]);
  // Arithmetic, file names and stray markers are not formatting.
  for (const plain of ["2*3*4", "snake_case_name", "a * b * c", "*", "قيمة*غير*منسقة"]) assert.deepEqual(whatsappRichText(plain), [{ text: plain }], plain);
  // The sentence's full stop is not part of the address; a query string is.
  assert.deepEqual(whatsappRichText("حاول من https://example.test/donation-failed."), [{ text: "حاول من " }, { text: "https://example.test/donation-failed", href: "https://example.test/donation-failed" }, { text: "." }]);
  assert.equal(whatsappRichText("http://example.test/a?b=1&c=2")[0].href, "http://example.test/a?b=1&c=2");
  // Nothing but http(s) is ever made into a link.
  for (const unsafe of ["javascript:alert(1)", "data:text/html,x", "ftp://host/file", "https://", "www.example.com"]) assert.equal(whatsappRichText(unsafe).some((part) => part.href), false, unsafe);
  assert.deepEqual(whatsappRichText(null), []);
});
