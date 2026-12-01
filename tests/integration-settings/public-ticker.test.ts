import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { generateTickerDisplay, normalizeTickerDisplayNames } from "../../lib/donations/public-ticker-display";

// Ticker cases of Minber's video-platform-and-public-ticker.test.ts (the video cases are not ported: no videos).
test("legacy ticker display values remain explicit and real feeds delegate to the masked reader", () => {
  const names = ["اسم عرض أول", "اسم عرض ثانٍ"];
  const event = generateTickerDisplay({
    donorNames: names,
    amountRanges: [{ minAmount: 20, maxAmount: 30, probability: 100, label: "medium" }],
  }, ["سقيا غزة"], () => 0.5);

  assert.deepEqual(event, {
    name: names[1],
    amount: 25,
    categoryName: "سقيا غزة",
  });
  const route = readFileSync("app/api/live-donation-ticker/route.ts", "utf8");
  assert.match(route, /donorNames: ticker\.donorNames/);
  assert.match(route, /publicTickerEntries/);
  assert.match(route, /prisma\.\$transaction/);
  assert.match(route, /allowedUpdates\.isActive === true[\s\S]*?where: \{ id: \{ not: id \} \}[\s\S]*?data: \{ isActive: false \}/);
});

test("ticker refuses incomplete operator lists rather than inventing a name or amount", () => {
  assert.equal(generateTickerDisplay({ donorNames: [], amountRanges: [{ minAmount: 10, maxAmount: 20, probability: 100, label: "" }] }), null);
  assert.equal(generateTickerDisplay({ donorNames: ["Configured"], amountRanges: [] }), null);
});

test("ticker display names are trimmed and rejected rather than silently truncated", () => {
  assert.deepEqual(normalizeTickerDisplayNames(["  First  ", "", "Second"]), ["First", "Second"]);
  assert.equal(normalizeTickerDisplayNames(["x".repeat(81)]), null);
  assert.equal(normalizeTickerDisplayNames(Array.from({ length: 101 }, (_, i) => `Name ${i}`)), null);
  assert.equal(normalizeTickerDisplayNames(["Valid", 3]), null);
});
