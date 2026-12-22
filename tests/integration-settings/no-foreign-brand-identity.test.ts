import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// The port brings Minber al-Aqsa's improvements, never its identity. lib/brand/brand-data.ts had
// carried Minber-i Aksa's and Burak Derneği's full profiles — names, websites, missions, colour
// palettes and asset notes — and the dashboard's legacy archive page rendered them. This check
// keeps the brand repository to this organization alone.
const SRC = fs.readFileSync("lib/brand/brand-data.ts", "utf8");

test("the brand repository holds only this organization's identity", () => {
  const profileIds = [...SRC.matchAll(/\bid: "(brand_[a-z0-9_]+)"/g)].map((m) => m[1]);
  assert.ok(profileIds.length > 0, "no brand profile found at all");
  for (const id of profileIds) assert.equal(id, "brand_yedicihan", `foreign brand profile: ${id}`);

  const referenced = [...SRC.matchAll(/profileId: "(brand_[a-z0-9_]+)"/g)].map((m) => m[1]);
  for (const id of referenced) assert.equal(id, "brand_yedicihan", `entry belongs to another brand: ${id}`);

  for (const site of [...SRC.matchAll(/website: "([^"]+)"/g)].map((m) => m[1])) {
    assert.match(site, /yedicihan/i, `foreign website in the brand repository: ${site}`);
  }

  assert.doesNotMatch(SRC, /minber|aksa|burak|منبر/i, "another organization is named in the brand repository");
});

test("only this organization's key is accepted, so stored rows for another are ignored", () => {
  for (const file of ["lib/brand/brand-types.ts", "lib/brand/brand-repository.ts"]) {
    assert.doesNotMatch(fs.readFileSync(file, "utf8"), /minber|aksa|burak|منبر/i, file);
  }
});
