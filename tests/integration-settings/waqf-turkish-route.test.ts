/**
 * Turkish reaches the waqf page by the Turkish word for an endowment: /tr/vakif.
 * The old /tr/waqf must keep working — as a permanent redirect, not a dead link —
 * and no other language may be moved off /waqf.
 *
 * The route folder has to stay plain ASCII. Next builds a non-ASCII route folder
 * but leaves it out of routes-manifest.json, so it answers 404 in production; that
 * is exactly how /ar/رمضان broke. The Turkish spelling "vakıf" is accepted as a
 * redirect instead of being made into a folder.
 */
import { strict as assert } from "node:assert";
import { readFileSync, existsSync } from "node:fs";
import test from "node:test";

// Tests run from the repository root, like the other checks in this folder.
const read = (p: string) => readFileSync(p, "utf8");

test("Turkish waqf route exists and the shared one excludes Turkish", () => {
  assert.ok(existsSync("app/[locale]/vakif/page.tsx"), "app/[locale]/vakif/page.tsx is missing");
  const turkish = read("app/[locale]/vakif/page.tsx");
  assert.match(turkish, /ONLY_LOCALE\s*=\s*"tr"/, "the Turkish route must serve Turkish only");

  const shared = read("app/[locale]/waqf/page.tsx");
  assert.match(shared, /EXCLUDED_LOCALES\s*=\s*\["tr"\]/, "/waqf must no longer serve Turkish itself");
});

test("every waqf route folder is plain ASCII", () => {
  for (const folder of ["app/[locale]/waqf", "app/[locale]/vakif"]) {
    assert.ok(/^[\x20-\x7e]+$/.test(folder), `${folder} must be ASCII: a non-ASCII route 404s in production`);
  }
});

test("the old Turkish URL redirects permanently rather than breaking", () => {
  const config = read("next.config.ts");
  assert.match(
    config,
    /source:\s*"\/tr\/waqf",\s*destination:\s*"\/tr\/vakif",\s*permanent:\s*true/,
    "/tr/waqf must redirect permanently to /tr/vakif",
  );
  // Raw and percent-encoded, because the request can arrive either way.
  assert.ok(config.includes('source: "/tr/vak\\u0131f"'), "the dotless-i spelling must redirect too");
  assert.ok(config.includes('source: "/tr/vak%C4%B1f"'), "the percent-encoded spelling must redirect too");
});

test("the slug helper moves Turkish only", () => {
  const config = read("lib/waqf/config.ts");
  assert.match(config, /WAQF_SLUG_BY_LOCALE[^=]*=\s*\{\s*tr:\s*"vakif"\s*\}/, "only Turkish gets its own slug");
  assert.match(config, /return WAQF_SLUG_BY_LOCALE\[locale\] \?\? "waqf"/, "every other locale must fall back to waqf");
});

test("links to the page are built from the slug, never hardcoded", () => {
  assert.match(
    read("components/Navbar.tsx"),
    /href:\s*waqfPathForLocale\(locale\)/,
    "the navbar link must follow the locale's own slug",
  );
  assert.match(
    read("app/[locale]/waqf/_components/WaqfPageContent.tsx"),
    /new URL\(`\/\$\{locale\}\$\{waqfPathForLocale\(locale\)\}`/,
    "a shared link must carry the locale's own slug",
  );
});

test("hreflang and the sitemap name each language's own path", () => {
  assert.match(
    read("lib/waqf/page-shared.tsx"),
    /buildHreflang\(waqfPathForLocale\(locale\), locale, waqfPathForLocale\)/,
    "hreflang must list Turkish at /tr/vakif, not at a URL that redirects",
  );
  const sitemap = read("app/sitemap.ts");
  assert.match(sitemap, /pathForLocale:\s*waqfPathForLocale/, "the sitemap's waqf entry must use the per-locale path");
  assert.match(
    read("lib/seo.ts"),
    /pathForLocale\?:\s*\(locale: string\) => string/,
    "buildHreflang must accept a per-locale path",
  );
});
