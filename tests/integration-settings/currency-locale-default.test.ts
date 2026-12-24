/**
 * Turkish opens in lira, and the language and currency pickers are reachable from the
 * phone header without opening the menu.
 *
 * The default is only ever filled in when there is no `?currency=` and no cookie, so a
 * visitor who chose a currency — or followed a link carrying one — is never overridden.
 */
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import test from "node:test";

import { CURRENCY_BY_LOCALE, currencyForLocale, localeFromPath } from "../../lib/currency-for-locale";

const LOCALES = ["ar", "en", "fr", "tr", "id", "pt", "es", "de"];
const read = (p: string) => readFileSync(p, "utf8");

test("Turkish defaults to lira and no other language is moved", () => {
  assert.equal(currencyForLocale("tr"), "TRY");
  for (const locale of LOCALES.filter((l) => l !== "tr")) {
    assert.equal(currencyForLocale(locale), null, `${locale} must fall through to country detection`);
  }
  assert.equal(currencyForLocale(null), null);
  assert.equal(currencyForLocale("xx"), null, "an unknown locale must not get a currency");
  assert.deepEqual(Object.keys(CURRENCY_BY_LOCALE), ["tr"]);
});

test("the locale is read from the path, and only a supported one counts", () => {
  assert.equal(localeFromPath("/tr/vakif", LOCALES), "tr");
  assert.equal(localeFromPath("/tr", LOCALES), "tr");
  assert.equal(localeFromPath("/ar/zakat", LOCALES), "ar");
  assert.equal(localeFromPath("/", LOCALES), null);
  assert.equal(localeFromPath("/campaigns", LOCALES), null, "a path segment that is not a locale must not match");
  assert.equal(localeFromPath("/trx/page", LOCALES), null, "a prefix match must not count as the locale");
});

test("the default is applied only when nothing was chosen", () => {
  const middleware = read("middleware.ts");
  assert.match(
    middleware,
    /if \(!normalized && !req\.cookies\.get\('currency'\)\)/,
    "the middleware must skip the default when a currency is already chosen",
  );
  assert.match(middleware, /currencyForLocale\(localeFromPath\(pathname, SUPPORTED_LOCALES\)\)/);
  assert.match(middleware, /currencyForCountry/, "country detection must remain for the other languages");

  const sync = read("components/CurrencyFromUrlSync.tsx");
  assert.match(sync, /if \(!Cookies\.get\("currency"\)\)/);
  assert.match(sync, /currencyForLocale\(localeFromPath\(pathname, SUPPORTED_LOCALES\)\) \?\? "USD"/);
});

test("the phone header carries both pickers", () => {
  const navbar = read("components/Navbar.tsx");
  const strip = navbar.slice(navbar.indexOf("Phones: a slim bar"), navbar.indexOf("Top Utility Bar"));
  assert.ok(strip.includes("<CurrencySelector"), "the phone bar must hold the currency picker");
  assert.ok(strip.includes("<LanguageSwitcher"), "the phone bar must hold the language picker");
  assert.ok(strip.includes("lg:hidden"), "the bar stays phone-only");
});

test("a picker's panel opens inward, so Arabic does not push it off screen", () => {
  for (const file of ["components/CurrencySelector.tsx", "components/LanguageSelector.tsx"]) {
    const source = read(file);
    assert.ok(
      !/absolute right-0 top-full/.test(source),
      `${file} anchors its panel to the right: in Arabic the control sits at the left edge and the panel is cut off`,
    );
    assert.match(source, /absolute end-0 top-full/, `${file} must anchor its panel to the end side`);
  }
});
