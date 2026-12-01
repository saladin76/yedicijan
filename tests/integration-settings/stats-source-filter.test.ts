import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
// Ported from Minber al-Aqsa #287 and adapted to Yedicihan's stats route, where the owner's #39 gateway
// (provider) filter wraps the source filter instead of the other way round.
const s = fs.readFileSync("app/api/admin/stats/route.ts", "utf8");
test("the home KPIs read and apply the donation-source filter like the chart and the list", () => {
  assert.match(s, /const source = searchParams\.get\('source'\)/);
  assert.match(s, /mergeDonationProviderFilter\(mergeDonationSourceFilter\(/);
  const get = s.slice(s.indexOf("export async function GET"));
  // the three donation scopes plus the two item aggregates all pass the source on, next to the gateway
  assert.equal((get.match(/source,\s*provider\)/g) ?? []).length, 2);
  assert.ok((get.match(/^\s*source,\s*$/gm) ?? []).length >= 3, "the three donation scopes pass the source");
});
test("the page sends the source filter to the KPI stats and to today's card", () => {
  const page = fs.readFileSync("app/(dashboard)/dashboard/page.tsx", "utf8");
  // Minber al-Aqsa's shared scope helpers serialize every filter, the source included.
  assert.match(page, /dashboardStatsScopeParams\(/);
  assert.match(page, /source: donationSourceFilter/);
  const scope = fs.readFileSync("lib/dashboard/home-donation-scope.ts", "utf8");
  assert.match(scope, /source/);
});
