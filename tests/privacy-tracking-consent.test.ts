import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  hashUserIdentifiers,
  normalizeEmailForHash,
  normalizePhoneForHash,
  sha256Hex,
} from "../lib/tracking/pii-hash";
import {
  DENIED_CONSENT,
  hasAnyConsent,
  hasConsent,
  parseConsentValue,
  readCookieFromString,
  serializeConsentValue,
} from "../lib/tracking/consent";

const sha = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");

test("sha256Hex matches the standard SHA-256 digest", async () => {
  for (const value of ["", "abc", "donor@example.org", "ملاحظة عربية"]) {
    assert.equal(await sha256Hex(value), sha(value));
  }
});

test("email normalization trims and lowercases, and rejects non-emails", () => {
  assert.equal(normalizeEmailForHash("  Donor@Example.ORG "), "donor@example.org");
  assert.equal(normalizeEmailForHash("not-an-email"), null);
  assert.equal(normalizeEmailForHash(""), null);
  assert.equal(normalizeEmailForHash(null), null);
});

test("phone normalization keeps digits only and rejects too-short values", () => {
  assert.equal(normalizePhoneForHash("+90 530 651 65 49"), "905306516549");
  assert.equal(normalizePhoneForHash("(530) 651-6549"), "5306516549");
  assert.equal(normalizePhoneForHash("12345"), null);
  assert.equal(normalizePhoneForHash(undefined), null);
});

test("hashUserIdentifiers returns digests only, never the raw values", async () => {
  const raw = { email: "Donor@Example.org", phone: "+905306516549", external_id: "user-123" };
  const hashed = await hashUserIdentifiers(raw);
  assert.equal(hashed.email, sha("donor@example.org"));
  assert.equal(hashed.phone, sha("905306516549"));
  assert.equal(hashed.external_id, sha("user-123"));
  const serialized = JSON.stringify(hashed);
  assert.ok(!serialized.includes("Donor"), "raw email must not appear");
  assert.ok(!serialized.includes("905306516549"), "raw phone must not appear");
  assert.ok(!serialized.includes("user-123"), "raw external id must not appear");
});

test("hashUserIdentifiers omits identifiers that do not normalize", async () => {
  assert.deepEqual(await hashUserIdentifiers({ email: "bad", phone: "1", external_id: "" }), {});
  assert.deepEqual(await hashUserIdentifiers({}), {});
});

test("consent defaults to DENIED for every category when no cookie exists", () => {
  for (const raw of [null, undefined, "", "garbage", "v1.1.1", "v2.1.1.1700000000", "v1.2.0.1700000000", "v1.1.1.x"]) {
    const state = parseConsentValue(raw);
    assert.deepEqual(state, DENIED_CONSENT, `value ${JSON.stringify(raw)} must be denied`);
    assert.equal(hasAnyConsent(state), false);
  }
});

test("an explicit choice round-trips and grants only the categories it names", () => {
  const value = serializeConsentValue({ analytics: true, marketing: false }, 1_700_000_000.9);
  assert.equal(value, "v1.1.0.1700000000");
  const state = parseConsentValue(value);
  assert.equal(state.decidedAt, 1_700_000_000);
  assert.equal(hasConsent(state, "analytics"), true);
  assert.equal(hasConsent(state, "marketing"), false);
  assert.equal(hasAnyConsent(state), true);
});

test("an explicit denial is stored and grants nothing", () => {
  const state = parseConsentValue(serializeConsentValue({ analytics: false, marketing: false }, 1_700_000_000));
  assert.notEqual(state.decidedAt, null);
  assert.equal(hasAnyConsent(state), false);
});

test("hasConsent requires an explicit decision, not just a true flag", () => {
  assert.equal(hasConsent({ analytics: true, marketing: true, decidedAt: null }, "marketing"), false);
});

test("readCookieFromString finds the named cookie among others", () => {
  const cookie = "a=1; yc_consent=v1.1.1.1700000000; b=2";
  assert.equal(readCookieFromString(cookie, "yc_consent"), "v1.1.1.1700000000");
  assert.equal(readCookieFromString(cookie, "missing"), undefined);
});
