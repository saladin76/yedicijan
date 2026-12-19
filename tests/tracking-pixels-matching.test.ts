import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const px = readFileSync("components/TrackingPixels.tsx", "utf8").replace(/\r\n/g, "\n");

test("Meta gets a content_type it accepts", () => {
  // Meta takes "product" or "product_group" only; anything else loses the event its matching.
  assert.ok(!px.includes('content_type: "donation"'));
  assert.ok(px.includes('content_type: "product"'));
});

test("every TikTok event carries a content_id", () => {
  const block = px.slice(px.indexOf("window.ttq.track("), px.indexOf("window.ttq.track(") + 700);
  assert.ok(block.includes('?? "donation"'), "content_id falls back");
  assert.ok(block.includes('d.cause_name ?? "Donation"'), "content_name falls back");
});

test("no personal data goes into GA4 event parameters", () => {
  const ga4 = px.slice(px.indexOf("const ga4"), px.indexOf("window.gtag(", px.indexOf("const ga4")));
  for (const field of ["ga4.email", "ga4.phone", "ga4.first_name", "ga4.last_name"]) {
    assert.ok(!ga4.includes(field), field);
  }
  // the non-identifying fields GA4 does allow are still sent
  for (const field of ["ga4.city", "ga4.country", "ga4.external_id"]) {
    assert.ok(ga4.includes(field), field);
  }
});

test("TikTok matching is flushed for details typed before the script loaded", () => {
  const inject = px.slice(px.indexOf('}(window,document,"ttq");'));
  const flush = inject.slice(0, inject.indexOf("// X (Twitter) Pixel"));
  assert.ok(flush.includes("const pending = userDataRef.current"));
  assert.ok(flush.includes("window.ttq?.identify?.({"));
  assert.ok(flush.includes("phone_number: pending.phone"));
});
