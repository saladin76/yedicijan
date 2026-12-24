import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// Owner's decision (24 December 2026): one waqf share costs ₺3,000 in Turkish lira, pinned rather
// than converted, so the price does not drift with the daily rate. Everything else keeps the live
// conversion, and the donation is still recorded in USD — worked out from the lira actually charged.
const CONFIG = fs.readFileSync("lib/waqf/config.ts", "utf8");
const PAGE = fs.readFileSync("app/[locale]/waqf/_components/WaqfPageContent.tsx", "utf8");

test("the lira price of a waqf share is 3,000 and lives with the other waqf constants", () => {
  assert.match(CONFIG, /export const WAQF_SHARE_TRY = 3000;/);
  assert.match(PAGE, /import \{ WAQF_SHARE_TRY \} from "@\/lib\/waqf\/config";/);
});

test("the pinned price applies to the page's own share, in lira only", () => {
  assert.match(
    PAGE,
    /getCurrency\(\) === "TRY" && usd === pageShareUSD \? WAQF_SHARE_TRY : conv\(usd\)/,
    "a fund or project priced differently from the page share must keep the live conversion",
  );
});

test("every share price shown on the page goes through the pinned helper", () => {
  assert.doesNotMatch(PAGE, /money\(conv\(/, "a share price is still being converted directly");
  for (const shown of ["money(unitPrice(minShareUSD))", "money(unitPrice(f.shareUSD))", "money(unitPrice(shareUSD(p)))"]) {
    assert.ok(PAGE.includes(shown), `missing: ${shown}`);
  }
});

test("the dollar figure follows the lira actually charged, not the share's USD price", () => {
  assert.match(PAGE, /const amount = lineTotal\(it\.unitUSD, it\.qty\);/);
  assert.match(PAGE, /pinned\s*\n?\s*\? Math\.round\(\(amount \/ perUSD\) \* 100\) \/ 100/);
});
