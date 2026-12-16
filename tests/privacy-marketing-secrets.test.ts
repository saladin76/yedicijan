import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  applySecretField,
  decryptSecretValue,
  encryptSecretValue,
  isEncryptedSecret,
  MarketingSecretError,
  maskSecret,
  maskSecretFields,
  readStoredSecret,
} from "../lib/marketing/secrets";

const KEY_A = crypto.randomBytes(32).toString("base64");
const KEY_B = crypto.randomBytes(32).toString("base64");
const ENV_KEYS = [
  "MARKETING_SECRET_KEY",
  "MARKETING_SECRET_KEY_VERSION",
  "MARKETING_SECRET_KEY_PREVIOUS",
  "MARKETING_SECRET_KEY_PREVIOUS_VERSION",
  "MARKETING_SECRET_LEGACY_PLAINTEXT",
  "NEXTAUTH_SECRET",
] as const;

function withEnv(overrides: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>>, fn: () => void) {
  const saved: Record<string, string | undefined> = {};
  for (const k of ENV_KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
  for (const [k, v] of Object.entries(overrides)) {
    if (v !== undefined) process.env[k] = v;
  }
  try {
    fn();
  } finally {
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
}

test("encrypt then decrypt returns the original value, and ciphertext hides it", () => {
  withEnv({ MARKETING_SECRET_KEY: KEY_A }, () => {
    const secret = "EAAB-super-secret-token-value";
    const stored = encryptSecretValue(secret);
    assert.ok(isEncryptedSecret(stored));
    assert.ok(stored.startsWith("v1:1:"), "key version is recorded");
    assert.ok(!stored.includes(secret));
    assert.equal(decryptSecretValue(stored), secret);
    assert.notEqual(encryptSecretValue(secret), stored, "random IV per value");
  });
});

test("tampered ciphertext fails authentication", () => {
  withEnv({ MARKETING_SECRET_KEY: KEY_A }, () => {
    const parts = encryptSecretValue("value-to-protect").split(":");
    const ct = Buffer.from(parts[4], "base64");
    ct[0] ^= 0xff;
    parts[4] = ct.toString("base64");
    assert.throws(() => decryptSecretValue(parts.join(":")), (e: unknown) => e instanceof MarketingSecretError && e.code === "DECRYPT_FAILED");
  });
});

test("encryption fails closed when MARKETING_SECRET_KEY is missing, and never falls back to NEXTAUTH_SECRET", () => {
  withEnv({ NEXTAUTH_SECRET: "some-nextauth-secret-value-123456" }, () => {
    assert.throws(() => encryptSecretValue("x"), (e: unknown) => e instanceof MarketingSecretError && e.code === "KEY_MISSING");
  });
});

test("an invalid key is rejected", () => {
  withEnv({ MARKETING_SECRET_KEY: "too-short" }, () => {
    assert.throws(() => encryptSecretValue("x"), (e: unknown) => e instanceof MarketingSecretError && e.code === "KEY_INVALID");
  });
});

test("rotation: a value written under the previous key still decrypts", () => {
  let stored = "";
  withEnv({ MARKETING_SECRET_KEY: KEY_A, MARKETING_SECRET_KEY_VERSION: "1" }, () => {
    stored = encryptSecretValue("rotated-secret");
  });
  withEnv({
    MARKETING_SECRET_KEY: KEY_B,
    MARKETING_SECRET_KEY_VERSION: "2",
    MARKETING_SECRET_KEY_PREVIOUS: KEY_A,
    MARKETING_SECRET_KEY_PREVIOUS_VERSION: "1",
  }, () => {
    assert.equal(decryptSecretValue(stored), "rotated-secret");
  });
  withEnv({ MARKETING_SECRET_KEY: KEY_B, MARKETING_SECRET_KEY_VERSION: "2" }, () => {
    assert.throws(() => decryptSecretValue(stored), (e: unknown) => e instanceof MarketingSecretError && e.code === "KEY_VERSION_UNKNOWN");
  });
});

test("plaintext legacy values are unreadable unless MARKETING_SECRET_LEGACY_PLAINTEXT=true", () => {
  withEnv({ MARKETING_SECRET_KEY: KEY_A }, () => {
    assert.throws(() => decryptSecretValue("plain-legacy-token"), (e: unknown) => e instanceof MarketingSecretError && e.code === "LEGACY_PLAINTEXT_DISABLED");
  });
  withEnv({ MARKETING_SECRET_KEY: KEY_A, MARKETING_SECRET_LEGACY_PLAINTEXT: "true" }, () => {
    assert.equal(decryptSecretValue("plain-legacy-token"), "plain-legacy-token");
  });
});

test("readStoredSecret is null-safe", () => {
  withEnv({ MARKETING_SECRET_KEY: KEY_A }, () => {
    assert.equal(readStoredSecret(null), null);
    assert.equal(readStoredSecret(""), null);
    assert.equal(readStoredSecret(encryptSecretValue("abc")), "abc");
  });
});

test("applySecretField stores ciphertext, ignores empty and masked sentinels, and clears on request", () => {
  withEnv({ MARKETING_SECRET_KEY: KEY_A }, () => {
    const target: Record<string, unknown> = {};
    applySecretField(target, "accessToken", "  plain-token-value  ");
    assert.ok(isEncryptedSecret(target.accessToken as string));
    assert.equal(decryptSecretValue(target.accessToken as string), "plain-token-value");

    const untouched: Record<string, unknown> = {};
    applySecretField(untouched, "accessToken", "");
    applySecretField(untouched, "accessToken", "•••");
    applySecretField(untouched, "accessToken", "…wxyz");
    applySecretField(untouched, "accessToken", "abcd…wxyz");
    assert.deepEqual(untouched, {}, "empty and masked sentinels never overwrite a stored secret");

    applySecretField(untouched, "accessToken", null, { clear: true });
    assert.equal(untouched.accessToken, null);
  });
});

test("applySecretField throws (fail closed) when the key is missing and a real value is supplied", () => {
  withEnv({}, () => {
    assert.throws(() => applySecretField({}, "clientSecret", "real-secret-value"), (e: unknown) => e instanceof MarketingSecretError);
    const empty: Record<string, unknown> = {};
    assert.doesNotThrow(() => applySecretField(empty, "clientSecret", ""));
  });
});

test("maskSecret never shows more than the last four plaintext characters and reveals nothing of ciphertext", () => {
  assert.equal(maskSecret(null), null);
  assert.equal(maskSecret("   "), null);
  assert.equal(maskSecret("short"), "•••");
  assert.equal(maskSecret("abcdefghijklmnop"), "…mnop");
  assert.ok(!maskSecret("abcdefghijklmnop")!.includes("abcd"), "the prefix is not shown");
  withEnv({ MARKETING_SECRET_KEY: KEY_A }, () => {
    const masked = maskSecret(encryptSecretValue("abcdefghijklmnop"));
    assert.equal(masked, "•••");
  });
});

test("maskSecretFields removes raw secret values from a row", () => {
  withEnv({ MARKETING_SECRET_KEY: KEY_A }, () => {
    const row = { id: "1", accessToken: encryptSecretValue("raw-access-token-xyz"), clientSecret: null };
    const out = maskSecretFields(row as unknown as Record<string, unknown>) as Record<string, unknown>;
    assert.equal("accessToken" in out, false);
    assert.equal(out.accessTokenMasked, "•••");
    assert.equal(out.accessTokenPresent, true);
    assert.equal(out.clientSecretPresent, false);
    assert.ok(!JSON.stringify(out).includes("raw-access-token-xyz"));
  });
});
