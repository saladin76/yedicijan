/**
 * Ramadan prices are stored in USD and must be shown in whatever currency the visitor picked,
 * like every other page. The page used to print a dollar sign in front of the stored number, so
 * choosing Turkish lira in the switcher changed nothing on screen, and every cart line was
 * created with currency "USD" whatever the visitor had selected.
 */
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import test from "node:test";

const PAGE = "app/[locale]/_components/RamadanPageContent.tsx";

test("the page reads the visitor's currency", () => {
  const source = readFileSync(PAGE, "utf8");
  assert.match(source, /useCurrency\(\)/, "the page must read the currency context");
  assert.match(source, /convertToCurrency\(usd\)/, "prices must be converted, not printed as stored");
});

test("no price is printed with a hardcoded dollar sign", () => {
  const source = readFileSync(PAGE, "utf8");
  // A literal "$" immediately before an interpolated amount is the bug this guards against.
  assert.ok(
    !/\$\{?\s*(item\.priceUSD|row\.subtotal|grandTotal)/.test(source.replace(/\$\{symbol\}/g, "")),
    "a price is still rendered with a literal $ instead of the chosen currency's symbol",
  );
  assert.match(source, /money\(conv\(item\.priceUSD\)\)/, "the item price must go through the formatter");
  assert.match(source, /money\(conv\(grandTotal\)\)/, "the total must go through the formatter");
});

test("a cart line carries the chosen currency and the USD value", () => {
  const source = readFileSync(PAGE, "utf8");
  assert.match(source, /currency: getCurrency\(\)/, 'the line must not be fixed to "USD"');
  assert.ok(!/currency: "USD"/.test(source), "a hardcoded USD currency is back on the cart line");
  assert.match(source, /amountUSD = Math\.round\(q \* item\.priceUSD \* 100\) \/ 100/, "amountUSD must stay in USD");
  assert.match(source, /const amount = Math\.round\(conv\(amountUSD\) \* 100\) \/ 100/, "amount must be converted");
});
