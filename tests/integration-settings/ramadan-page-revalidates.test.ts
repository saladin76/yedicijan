/**
 * The Ramadan page reads its packages from the database and is switched on and off from the
 * dashboard. With no route-segment revalidate, Next prerenders it once at build time and keeps
 * serving that HTML, so the switch changes nothing until the next deploy: after the first seed
 * the flag read `isActive: true` in the database while the live page still said "قريبًا".
 */
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import test from "node:test";

const ROUTES = ["app/[locale]/ramadan/page.tsx", "app/[locale]/ramazan/page.tsx"];

test("every Ramadan route revalidates instead of being frozen at build time", () => {
  for (const route of ROUTES) {
    const source = readFileSync(route, "utf8");
    const match = source.match(/export const revalidate = (\d+);/);
    assert.ok(match, `${route} has no revalidate: the dashboard switch would not reach visitors`);
    const seconds = Number(match[1]);
    assert.ok(seconds > 0, `${route} must revalidate, not be cached forever`);
    assert.ok(seconds <= 300, `${route} revalidates every ${seconds}s — too slow for an on/off switch`);
  }
});
