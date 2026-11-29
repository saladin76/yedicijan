import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
// Minber al-Aqsa #273 in Yedicihan's opt-in terms (campaigns send only to whatsappOptIn profiles), on Minber's
// communication engine: the STOP is recorded with Minber's marker and the opt-in is switched off.
const s = fs.readFileSync("lib/communication/webhook-service.ts", "utf8");
test("Meta 131050 (the recipient stopped marketing inside WhatsApp) switches that number's WhatsApp opt-in off", () => {
  assert.match(s, /event\.status === "FAILED" && \/\\b131050\\b\/\.test\(String\(event\.errorMessage \?\? ""\)\)/);
  assert.match(s, /data: \{ whatsappOptIn: false, consentSource: "meta-whatsapp-inbound-opt-out", lastConsentAt: new Date\(\) \}/);
  assert.match(s, /phoneMatchVariants\(phone\)/, "every stored shape of the number");
  assert.doesNotMatch(s, /\x08/, "no stray control characters");
});
test("recording it never blocks the webhook", () => {
  const start = s.indexOf("Meta 131050");
  const block = s.slice(start, s.indexOf("continue;", start));
  assert.match(block, /\.catch\(/);
});
test("every meta-whatsapp source counts as a STOP (Yedicihan's older rows and Minber's marker)", () => {
  const accounting = fs.readFileSync("lib/communication/campaign-audience-accounting.ts", "utf8");
  assert.match(accounting, /consentSource\?\.startsWith\("meta-whatsapp"\)/);
  assert.match(accounting, /return hasWhatsappOptIn\(profile\) \? null : "WHATSAPP_OPT_IN_REQUIRED";/);
});
