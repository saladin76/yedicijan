/**
 * Campaign ↔ Category is a MongoDB many-to-many: Prisma keeps both scalar arrays,
 * Campaign.categoryIds and Category.campaignIds, and reads category.campaigns from the
 * latter. Writing categoryIds directly leaves the category side empty, so the Ramadan
 * page found no items and kept showing "قريبًا" with the switch on and 67 campaigns
 * seeded. The relation must be written with `connect`, which maintains both sides.
 */
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import test from "node:test";

const SEED = "scripts/seed-ramadan-packages.ts";

test("the seed connects a campaign to its category instead of writing the array", () => {
  const source = readFileSync(SEED, "utf8");
  assert.match(
    source,
    /categories:\s*\{\s*connect:\s*\{\s*id:\s*categoryId\s*\}\s*\}/,
    "the seed must use `categories: { connect: ... }`",
  );
  assert.ok(
    !/\bcategoryIds:\s*\[/.test(source),
    "writing categoryIds directly leaves Category.campaignIds empty and hides every package",
  );
});

test("a repair script for already-seeded data ships beside the seed", () => {
  const repair = readFileSync("scripts/link-ramadan.ts", "utf8");
  assert.match(repair, /campaigns:\s*\{\s*connect:/, "the repair must connect, so Prisma writes both sides");
  assert.match(repair, /categoryIds:\s*\{\s*has:/, "the repair must find campaigns by the side the seed did write");
});
