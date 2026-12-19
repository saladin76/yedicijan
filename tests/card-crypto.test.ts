// Saved-card encryption: AES-256-GCM envelope, env-only keys, fail-closed, legacy read gate, no CVC.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as cardCrypto from "../lib/card-crypto";
import {
  CardCryptoError,
  cardCiphertextKeyVersion,
  cardLast4,
  decryptCard,
  encryptCard,
  isCurrentCardCiphertext,
} from "../lib/card-crypto";

const ENV_KEYS = [
  "CARD_ENCRYPTION_KEY",
  "CARD_ENCRYPTION_KEY_VERSION",
  "CARD_ENCRYPTION_KEY_PREVIOUS",
  "CARD_ENCRYPTION_KEY_PREVIOUS_VERSION",
  "CARD_LEGACY_ENCRYPTION_KEY",
  "NEXTAUTH_SECRET",
] as const;

const KEY_A = crypto.randomBytes(32).toString("base64");
const KEY_B = crypto.randomBytes(32).toString("base64");
const PAN = "4111111111111111";

const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const k of ENV_KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
});

afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

function configure(key = KEY_A, version = "1"): void {
  process.env.CARD_ENCRYPTION_KEY = key;
  process.env.CARD_ENCRYPTION_KEY_VERSION = version;
}

/** Produces a row in the pre-v2 format exactly as the old code did (AES-256-CBC, key = sha256(raw)). */
function legacyCiphertext(plain: string, raw: string): string {
  const iv = crypto.randomBytes(16);
  const key = crypto.createHash("sha256").update(raw).digest();
  const cipher = crypto.createCipheriv("aes-256-cbc", key, iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return iv.toString("hex") + ":" + enc.toString("hex");
}

function expectCryptoError(fn: () => unknown, code: string): void {
  assert.throws(fn, (err: unknown) => err instanceof CardCryptoError && err.code === code);
}

test("round-trips a PAN and writes the v2 envelope", () => {
  configure();
  const stored = encryptCard(PAN);
  assert.ok(isCurrentCardCiphertext(stored));
  assert.equal(stored.split(":").length, 5);
  assert.equal(cardCiphertextKeyVersion(stored), 1);
  assert.equal(decryptCard(stored), PAN);
  assert.ok(!stored.includes(PAN), "ciphertext must not contain the plaintext PAN");
});

test("uses a fresh 12-byte IV per record", () => {
  configure();
  const a = encryptCard(PAN);
  const b = encryptCard(PAN);
  assert.notEqual(a, b);
  assert.equal(Buffer.from(a.split(":")[2], "base64").length, 12);
  assert.equal(Buffer.from(b.split(":")[2], "base64").length, 12);
  assert.equal(Buffer.from(a.split(":")[3], "base64").length, 16, "auth tag is 16 bytes");
});

test("accepts a 32-byte hex key as well as base64", () => {
  configure(crypto.randomBytes(32).toString("hex"));
  assert.equal(decryptCard(encryptCard(PAN)), PAN);
});

test("tampered ciphertext or tag fails authentication", () => {
  configure();
  const parts = encryptCard(PAN).split(":");
  const ct = Buffer.from(parts[4], "base64");
  ct[0] ^= 0x01;
  expectCryptoError(() => decryptCard([...parts.slice(0, 4), ct.toString("base64")].join(":")), "DECRYPT_FAILED");

  const tag = Buffer.from(parts[3], "base64");
  tag[0] ^= 0x01;
  expectCryptoError(() => decryptCard([parts[0], parts[1], parts[2], tag.toString("base64"), parts[4]].join(":")), "DECRYPT_FAILED");
});

test("fails closed when CARD_ENCRYPTION_KEY is missing, even if NEXTAUTH_SECRET is set", () => {
  process.env.NEXTAUTH_SECRET = "some-nextauth-secret";
  expectCryptoError(() => encryptCard(PAN), "KEY_MISSING");
});

test("rejects a key that is not 32 bytes", () => {
  process.env.CARD_ENCRYPTION_KEY = "short-key";
  expectCryptoError(() => encryptCard(PAN), "KEY_INVALID");
});

test("rejects an invalid key version", () => {
  configure(KEY_A, "0");
  expectCryptoError(() => encryptCard(PAN), "KEY_VERSION_INVALID");
});

test("rotation: rows under the previous key version still decrypt, new writes use the current version", () => {
  configure(KEY_A, "1");
  const oldRow = encryptCard(PAN);

  configure(KEY_B, "2");
  process.env.CARD_ENCRYPTION_KEY_PREVIOUS = KEY_A;
  process.env.CARD_ENCRYPTION_KEY_PREVIOUS_VERSION = "1";

  assert.equal(decryptCard(oldRow), PAN);
  const newRow = encryptCard(PAN);
  assert.equal(cardCiphertextKeyVersion(newRow), 2);
  assert.equal(decryptCard(newRow), PAN);
});

test("an unknown key version is refused", () => {
  configure(KEY_A, "1");
  const row = encryptCard(PAN);
  configure(KEY_B, "2");
  expectCryptoError(() => decryptCard(row), "KEY_VERSION_UNKNOWN");
});

test("legacy rows are unreadable unless CARD_LEGACY_ENCRYPTION_KEY is explicitly set", () => {
  configure();
  const legacy = legacyCiphertext(PAN, "old-raw-secret");
  assert.ok(!isCurrentCardCiphertext(legacy));
  expectCryptoError(() => decryptCard(legacy), "LEGACY_KEY_MISSING");
});

test("legacy rows decrypt when CARD_LEGACY_ENCRYPTION_KEY is set, and never fall back to a literal", () => {
  configure();
  const legacy = legacyCiphertext(PAN, "old-raw-secret");
  process.env.CARD_LEGACY_ENCRYPTION_KEY = "old-raw-secret";
  assert.equal(decryptCard(legacy), PAN);

  process.env.CARD_LEGACY_ENCRYPTION_KEY = "wrong";
  expectCryptoError(() => decryptCard(legacy), "DECRYPT_FAILED");
});

test("cardLast4 returns only the last four digits", () => {
  assert.equal(cardLast4("4111 1111 1111 1111"), "1111");
  assert.equal(cardLast4("378282246310005"), "0005");
});

test("the module exports no CVC hashing or verification helpers", () => {
  const exported = Object.keys(cardCrypto);
  assert.ok(!exported.includes("hashCvc"));
  assert.ok(!exported.includes("verifyCvc"));
});

test("the credit-cards route never reads or persists a CVC", () => {
  const src = readFileSync(join(__dirname, "..", "app/api/credit-cards/route.ts"), "utf8");
  assert.ok(!/hashCvc|verifyCvc|bcrypt/.test(src));
  assert.ok(!/\.cvc\b|\bcvc\s*:|\bcvv\b/i.test(src), "route must not read or write a cvc/cvv field");
});
