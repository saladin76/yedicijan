import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// /ar/رمضان answered 404 in production while /tr/ramazan and /en/ramadan worked: Next builds a
// literal non-ASCII route folder (it appeared in .next/server/app/[locale]/) but never lists it in
// routes-manifest.json, so nothing routes to it. Arabic now reaches the shared /ramadan route
// through a rewrite, and keeps /ar/رمضان as its canonical URL.
const ARABIC_SEGMENT = "\u0631\u0645\u0636\u0627\u0646";

test("Arabic does not rely on a literal non-ASCII route folder", () => {
  assert.ok(
    !fs.existsSync(`app/[locale]/${ARABIC_SEGMENT}`),
    "the literal Arabic route folder is back: it builds but never registers, so the page 404s",
  );
});

test("the Arabic Ramadan URL is rewritten onto the shared route, in both spellings", () => {
  const config = fs.readFileSync("next.config.ts", "utf8");
  assert.match(config, /beforeFiles:/, "no beforeFiles rewrites in next.config.ts");
  for (const source of ['/ar/\\u0631\\u0645\\u0636\\u0627\\u0646', "/ar/%D8%B1%D9%85%D8%B6%D8%A7%D9%86"]) {
    assert.ok(config.includes(source), `missing rewrite source: ${source}`);
  }
  assert.match(config, /destination: "\/ar\/ramadan"/, "the rewrite does not point at /ar/ramadan");
});

test("the shared route serves Arabic and still refuses Turkish", () => {
  const page = fs.readFileSync("app/[locale]/ramadan/page.tsx", "utf8");
  assert.match(page, /EXCLUDED_LOCALES = \["tr"\]/, "Arabic must not be excluded from the shared route");
  assert.ok(fs.existsSync("app/[locale]/ramazan/page.tsx"), "Turkish keeps its own route");
});
