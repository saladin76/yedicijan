import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { declinedDonationLines } from "../lib/cart/restore";

const read = (p: string) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const cartRoute = read("app/api/cart/route.ts");
const dialog = read("components/CartPaymentDialog.tsx");
const failed = read("app/[locale]/donation-failed/page.tsx");
const client = read("lib/cart/client.ts");

test("a declined donation rebuilds into the lines the donor chose", () => {
  const lines = declinedDonationLines({
    currency: "USD",
    items: [
      { campaignId: "c1", amount: 25, amountUSD: 25, shareCount: 2, campaign: { title: "بئر", images: ["a.jpg", "b.jpg"] } },
      { campaignId: "c2", amount: 0, campaign: { title: "صفر" } },
      { campaignId: null, amount: 10 },
    ],
    categoryItems: [{ categoryId: "k1", amount: 1, amountUSD: 1, category: { name: "غزة", image: "g.jpg" } }],
  });
  assert.equal(lines.length, 2);
  assert.deepEqual(lines[0], {
    campaign: { id: "c1", title: "بئر", image: "a.jpg" },
    amount: 25, amountUSD: 25, currency: "USD", shareCount: 2,
  });
  assert.deepEqual(lines[1], {
    category: { id: "k1", name: "غزة", image: "g.jpg" },
    amount: 1, amountUSD: 1, currency: "USD",
  });
});

test("missing pieces fall back without dropping a payable line", () => {
  const lines = declinedDonationLines({ items: [{ campaignId: "c1", amount: 7 }] });
  assert.deepEqual(lines, [{ campaign: { id: "c1", title: "", image: null }, amount: 7, amountUSD: 7, currency: "USD" }]);
  assert.deepEqual(declinedDonationLines({}), []);
  assert.deepEqual(declinedDonationLines({ items: null, categoryItems: null }), []);
});

test("the cart is emptied only by its owner, and only through DELETE", () => {
  assert.ok(cartRoute.includes("export async function DELETE("));
  assert.ok(cartRoute.includes("deleteMany({ where: { userId: session.user.id } })"));
  // Unauthorized before any database call.
  const del = cartRoute.slice(cartRoute.indexOf("export async function DELETE("));
  assert.ok(del.indexOf("Unauthorized") < del.indexOf("deleteMany"));
});

test("checkout empties the basket only once the bank has confirmed", () => {
  // The old direct clearItems() calls are gone; both success paths go through the one helper.
  assert.ok(!/\bclearItems\(\)/.test(dialog));
  assert.equal(dialog.split("clearCartAfterPayment(").length - 1, 2);
  assert.equal(dialog.split("onSuccess?.()").length - 1, 2);
  // Nothing empties it on the failure path.
  const failurePath = dialog.slice(dialog.indexOf("const handlePayforFailure"), dialog.indexOf("let polls = 0"));
  assert.ok(!failurePath.includes("clearCartAfterPayment"));
  // The helper only touches the server rows for a signed-in donor.
  assert.ok(client.includes('await axios.delete("/api/cart")'));
  assert.ok(client.includes("if (signedIn) {"));
});

test("a declined donor gets their own choice back, not the project list", () => {
  assert.ok(failed.includes("restoreCartLines(donation"));
  assert.ok(failed.includes("CART_OPEN_EVENT"));
  assert.ok(!failed.includes('router.push("/campaigns")'));
  assert.ok(!failed.includes("/retry"));
  assert.ok(failed.includes('t("retry.restored")'));
});

test("the new text exists in every site language", () => {
  for (const locale of ["ar", "en", "tr", "fr", "de", "es", "pt", "id"]) {
    const m = JSON.parse(read(`i18n/messages/${locale}.json`));
    const r = m.DonationFailed.retry;
    assert.ok(typeof r.restored === "string" && r.restored.length > 8, locale);
    assert.ok(!/بضغطة واحدة نعيد المحاولة|one click/i.test(r.description), locale);
  }
});

test("the dashboard's six metric cards fill both rows", () => {
  const band = read("components/dashboard/HomeDonationSummary.tsx");
  assert.ok(!band.includes("xl:grid-cols-4"));
  assert.ok(band.includes("lg:grid-cols-3"));
});

test("a restore never doubles what is still in the cart", () => {
  const client = read("lib/cart/client.ts");
  // The cart is read first, and a line already there is counted instead of added again.
  assert.ok(client.includes("const already = await cartTargetIds(signedIn)"));
  assert.ok(client.includes("if (target && already.has(target)) { present += 1; continue; }"));
  assert.ok(client.indexOf("cartTargetIds(signedIn)") < client.indexOf("await addLineToCart(line, signedIn)"));
  // Signed-in donors are checked against the server cart, guests against their own.
  const fn = client.slice(client.indexOf("async function cartTargetIds"));
  assert.ok(fn.includes('axios.get("/api/cart")') && fn.includes("useCart.getState().items"));
});
