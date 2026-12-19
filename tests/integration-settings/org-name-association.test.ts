import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
// Ported from Minber al-Aqsa #278 for Yedicihan: a registered association (Derneği), never a foundation,
// in every enabled site language. "fundacional" (Spanish: founding) is not a name for the organization.
const FOUNDATION = /\b(foundation|fondation|stiftung|fundación|fundação|yayasan)\b|مؤسسة/i;
// Turkish "vakıf" is also the site's waqf (endowment) product vocabulary ("Vakfınız", "Belirli vakıf"), and JS \b
// does not end a word after "ı", so only a phrase that names the organization as a vakıf is flagged.
const TURKISH_ORG_AS_FOUNDATION = /yedicihan\s+vakf[ıi]|vakf[ıi]\s+yedicihan/i;
test("the organization is called an association in every enabled language", () => {
  for (const l of ["ar", "en", "fr", "tr", "id", "pt", "es", "de"]) {
    const s = fs.readFileSync(`i18n/messages/${l}.json`, "utf8");
    assert.doesNotMatch(s, FOUNDATION, l);
    assert.doesNotMatch(s, TURKISH_ORG_AS_FOUNDATION, l);
  }
  assert.match(fs.readFileSync("i18n/messages/de.json", "utf8"), /Quittung des Vereins/);
});
