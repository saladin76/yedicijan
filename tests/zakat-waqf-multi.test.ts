// Waqf: several funds/projects at once (shares add up), links per tab and per card.
// Zakat: own amount per country, on behalf of someone, shareable choice. All texts in 8 languages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { splitEqually } from "../lib/zakat/split";
import { parseWaqfLink, clampShares } from "../lib/waqf/link";

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");
const LOCALES = ["ar", "en", "fr", "tr", "id", "pt", "es", "de"];

test("zakat equal split: cents add up to the total exactly", () => {
  assert.deepEqual(splitEqually(250, 3), [83.33, 83.33, 83.34]);
  assert.deepEqual(splitEqually(100, 1), [100]);
  assert.deepEqual(splitEqually(0.05, 2), [0.02, 0.03]);
  for (const [t, n] of [[1000, 7], [333.33, 4], [19.99, 3]] as const) {
    const parts = splitEqually(t, n);
    assert.equal(Math.round(parts.reduce((a, b) => a + b, 0) * 100), Math.round(t * 100));
    assert.ok(parts.every((x) => x >= 0));
  }
  assert.deepEqual(splitEqually(0, 2), [0, 0]);
});

const funds = [{ key: "water", kind: "water" }, { key: "abc123", kind: "mosques" }, { key: "general", kind: "general" }];
const projects = [{ id: "p1", slug: "well-benin" }, { id: "p2", slug: null }];

test("waqf link: tab, funds by key or kind, projects by id or slug, shares for one choice", () => {
  assert.deepEqual(parseWaqfLink("?type=general&fund=water,mosques", funds, projects, true), { mode: "general", lines: [{ key: "f:water", qty: 1 }, { key: "f:abc123", qty: 1 }] });
  assert.deepEqual(parseWaqfLink("?type=designated&project=well-benin,p2", funds, projects, true).lines, [{ key: "p:p1", qty: 1 }, { key: "p:p2", qty: 1 }]);
  assert.deepEqual(parseWaqfLink("?fund=water&shares=4", funds, projects, true).lines, [{ key: "f:water", qty: 4 }]);
  // shares only applies to a single choice; duplicates are ignored; unknown names fall back.
  assert.deepEqual(parseWaqfLink("?fund=water,water,mosques&shares=4", funds, projects, true).lines.map((l) => l.qty), [1, 1]);
  assert.deepEqual(parseWaqfLink("?fund=nope", funds, projects, true).lines, [{ key: "f:water", qty: 1 }]);
  assert.deepEqual(parseWaqfLink("?type=designated", funds, projects, true), { mode: "pick", lines: [{ key: "p:p1", qty: 1 }] });
  // Designated waqf hidden from the dashboard: links cannot open it.
  assert.deepEqual(parseWaqfLink("?type=designated&project=p1", funds, projects, false), { mode: null, lines: [{ key: "f:water", qty: 1 }] });
  assert.deepEqual(parseWaqfLink("", [], [], true).lines, []);
  assert.equal(clampShares(0), 1);
  assert.equal(clampShares(123456), 9999);
  assert.equal(clampShares(2.7), 2);
});

test("waqf page: cards toggle in a basket, each with its own shares; one checkout for several", () => {
  const w = read("app/[locale]/waqf/_components/WaqfPageContent.tsx");
  assert.match(w, /const \[lines, setLines\] = useState<Line\[\]>\(\[\]\);/);
  assert.match(w, /onClick=\{\(\) => toggleLine\(key\)\}/);
  assert.equal((w.match(/\{on && cardStepper\(key, qty\)\}/g) ?? []).length, 2);
  assert.match(w, /const totalUSD = items\.reduce\(\(n, it\) => n \+ it\.unitUSD \* it\.qty, 0\);/);
  // One choice: the donation dialog as before; several: the cart, opened for one payment.
  assert.match(w, /if \(single\) \{\s*setOpen\(true\);/);
  assert.match(w, /if \(await addAllToCart\(\)\) window\.dispatchEvent\(new CustomEvent\(CART_OPEN_EVENT\)\);/);
  // Added choices leave the basket, so a retry after an error never adds them twice.
  assert.match(w, /if \(done\.length\) setLines\(\(cur\) => cur\.filter\(\(l\) => !done\.includes\(l\.key\)\)\);/);
  // No nested buttons: the stepper and the link sit beside the card's button, not inside it.
  assert.doesNotMatch(w, /<button[^>]*aria-pressed=\{on\}[^>]*>\s*<button/);
  // Links: a tab link, and a link on every fund and project card.
  assert.match(w, /copyLink\(linkFor\(\{ type: mode === "pick" \? "designated" : "general" \}\)\)/);
  assert.match(w, /linkFor\(\{ type: "general", fund: f\.key \}\)/);
  assert.match(w, /linkFor\(\{ type: "designated", project: p\.slug \|\| p\.id \}\)/);
  assert.match(w, /window\.history\.replaceState\(window\.history\.state, "", u\.toString\(\)\)/);
});

test("zakat page: own amount per country, on behalf of, shareable choice, every country in sight", () => {
  const z = read("app/[locale]/zakat/_components/ZakatPageContent.tsx");
  assert.match(z, /const totalToPay = customOn \? /);
  assert.match(z, /if \(!target \|\| !\(amount > 0\)\) continue;/);
  assert.match(z, /t\("payWith", \{ amount: money\(totalToPay\) \}\)/);
  assert.match(z, /t\("onBehalfOf", \{ name: behalfName/);
  assert.match(z, /u\.searchParams\.set\("country", selectedDests\.join\(","\)\)/);
  assert.match(z, /const pillRow = "flex flex-wrap gap-1/);
  // Choosing a preset, typing an amount or using the calculator returns to the equal split.
  assert.equal((z.match(/setSplit\("equal"\);/g) ?? []).length, 3);
});

test("new texts exist in all eight languages", () => {
  for (const l of LOCALES) {
    const m = JSON.parse(read(`i18n/messages/${l}.json`));
    for (const k of ["tabLink", "cardLink", "copyLink", "linkCopied", "multiOk", "choices", "emptyBasket", "remove", "multiPayNote", "sharesObj"]) assert.ok(m.Waqf[k], `${l} Waqf.${k}`);
    for (const k of ["shareChoice", "linkCopied", "copyLink", "customActive", "forWhom", "forWhom_self", "forWhom_other", "behalfName", "onBehalfOf", "splitTitle", "splitCustomCta", "splitEqualCta", "amountFor"]) assert.ok(m.Zakat[k], `${l} Zakat.${k}`);
    assert.match(m.Zakat.onBehalfOf, /\{name\}/);
  }
  assert.match(JSON.parse(read("i18n/messages/ar.json")).Waqf.sharesObj, /two \{سهمين\}/);
});
