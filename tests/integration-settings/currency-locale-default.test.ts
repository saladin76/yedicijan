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

import {
  CURRENCY_BY_LOCALE,
  currencyForLocale,
  localeFromPath,
  mayReplaceCurrency,
  CURRENCY_CHOSEN,
  CURRENCY_AUTOMATIC,
} from "../../lib/currency-for-locale";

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

test("only a currency nobody chose may be revised", () => {
  assert.equal(mayReplaceCurrency(CURRENCY_CHOSEN), false, "a chosen currency is final");
  assert.equal(mayReplaceCurrency(CURRENCY_AUTOMATIC), true);
  assert.equal(mayReplaceCurrency(undefined), true, "a cookie from before this existed counts as automatic");
  assert.equal(mayReplaceCurrency(null), true);
});

test("the middleware fills in, and revises, without touching a choice", () => {
  const middleware = read("middleware.ts");
  assert.match(middleware, /currencyForLocale\(localeFromPath\(pathname, SUPPORTED_LOCALES\)\)/);
  assert.match(middleware, /currencyForCountry/, "country detection must remain for the other languages");
  assert.match(middleware, /mayReplaceCurrency\(req\.cookies\.get\(CURRENCY_SOURCE_COOKIE\)\?\.value\)/,
    "an existing currency may only be revised when nobody chose it");
  assert.match(middleware, /currencySource = CURRENCY_AUTOMATIC/, "an automatic choice must be recorded as such");
  assert.match(middleware, /currencyParam \? CURRENCY_CHOSEN : null/, "a link's currency counts as chosen");

  const sync = read("components/CurrencyFromUrlSync.tsx");
  assert.match(sync, /currencyForLocale\(localeFromPath\(pathname, SUPPORTED_LOCALES\)\) \?\? "USD"/);
  assert.match(sync, /CURRENCY_SOURCE_COOKIE, CURRENCY_AUTOMATIC/);
});

test("picking a currency marks it as the visitor's own", () => {
  assert.match(
    read("components/CurrencySelector.tsx"),
    /Cookies\.set\(CURRENCY_SOURCE_COOKIE, CURRENCY_CHOSEN/,
    "the selector must record that the visitor chose this",
  );
});

test("the phone header carries both pickers beside the cart, and no donate pill", () => {
  const navbar = read("components/Navbar.tsx");
  const row = navbar.slice(navbar.indexOf("Phones: the language and currency pickers"), navbar.indexOf("Cart button"));
  assert.ok(row.includes("<CurrencySelector"), "the currency picker must sit beside the cart");
  assert.ok(row.includes("<LanguageSwitcher"), "the language picker must sit beside the cart");
  assert.ok(row.includes("lg:hidden"), "both stay phone-only");
  assert.ok(
    !/lg:hidden inline-flex h-10 items-center gap-1\.5 rounded-full bg-burgundy/.test(navbar),
    "the phone donate pill is back: the giving pages are already one tap away above",
  );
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
