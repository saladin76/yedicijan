import test from "node:test";
import assert from "node:assert/strict";
import { buildLocaleLinks, validateLocaleSlug, LOCALE_SLUG_MAX_LENGTH } from "../lib/campaigns/locale-link-rules";

test("valid slugs: lowercase Latin, digits, single dashes, and Arabic letters", () => {
  for (const slug of ["water-well", "puits-2", "a", "حفر-البئر", "kuyu"]) {
    const result = validateLocaleSlug(slug);
    assert.equal(result.ok, true, slug);
    if (result.ok) assert.equal(result.slug, slug);
  }
});

test("trims surrounding whitespace before validating", () => {
  const result = validateLocaleSlug("  water-well  ");
  assert.deepEqual(result, { ok: true, slug: "water-well" });
});

test("rejects empty, non-string and over-long slugs", () => {
  assert.equal(validateLocaleSlug("").ok, false);
  assert.equal(validateLocaleSlug("   ").ok, false);
  assert.equal(validateLocaleSlug(42).ok, false);
  assert.equal(validateLocaleSlug(null).ok, false);
  assert.equal(validateLocaleSlug("a".repeat(LOCALE_SLUG_MAX_LENGTH + 1)).ok, false);
  assert.equal(validateLocaleSlug("a".repeat(LOCALE_SLUG_MAX_LENGTH)).ok, true);
});

test("rejects uppercase instead of silently lowercasing", () => {
  const result = validateLocaleSlug("Water-Well");
  assert.equal(result.ok, false);
});

test("rejects spaces, punctuation, slashes, leading/trailing and doubled dashes", () => {
  for (const bad of ["water well", "water_well", "water/well", "../admin", "-well", "well-", "wa--ll", "well?x=1", "well.html", "<script>"]) {
    assert.equal(validateLocaleSlug(bad).ok, false, bad);
  }
});

test("buildLocaleLinks uses the locale slug, then the base slug, and builds the public URL", () => {
  const links = buildLocaleLinks("base-slug", [{ locale: "fr", slug: "puits-fr" }, { locale: "en", slug: "" }], ["ar", "en", "fr"]);
  assert.deepEqual(links, [
    { locale: "ar", slug: "base-slug", url: "/ar/campaign/base-slug" },
    { locale: "en", slug: "base-slug", url: "/en/campaign/base-slug" },
    { locale: "fr", slug: "puits-fr", url: "/fr/campaign/puits-fr" },
  ]);
});

test("buildLocaleLinks returns null slug and url when no slug exists", () => {
  const links = buildLocaleLinks(null, [], ["ar"]);
  assert.deepEqual(links, [{ locale: "ar", slug: null, url: null }]);
});
