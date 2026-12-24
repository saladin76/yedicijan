import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
// Ported from Minber al-Aqsa #278 for Yedicihan: a registered association (Derneği / Verein),
// never a foundation. The check is scoped to the strings that NAME the organization, because
// the banned words are legitimate elsewhere on this site: Turkish "vakıf" and German "Stiftung"
// are the zakat/waqf pages' own vocabulary for the endowment itself (#39), and Arabic uses
// «مؤسسة» generically for a charitable institution beside the official Arabic name
// (owner's decision, 2026-12-21; the same name as tests/ar-identity.test.ts).
const FOUNDATION = /\b(foundation|fondation|stiftung|fundación|fundação|yayasan|vakf[ıi])\b/i;
const ORGANIZATION = /Yedicihan|يدي جيهان|الهيئة الدولية للإغاثة الإنسانية/;

function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (value && typeof value === "object") for (const v of Object.values(value)) strings(v, out);
  return out;
}

test("the organization is never called a foundation in any enabled language", () => {
  for (const l of ["ar", "en", "fr", "tr", "id", "pt", "es", "de"]) {
    const named = strings(JSON.parse(fs.readFileSync(`i18n/messages/${l}.json`, "utf8"))).filter((s) =>
      ORGANIZATION.test(s),
    );
    assert.ok(named.length > 0, `${l}: no string names the organization at all`);
    for (const s of named) assert.doesNotMatch(s, FOUNDATION, `${l}: ${s}`);
  }
  assert.match(fs.readFileSync("i18n/messages/de.json", "utf8"), /Quittung des Vereins/);
});
