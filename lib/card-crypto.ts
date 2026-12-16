import crypto from "crypto";

/**
 * Saved-card encryption.
 *
 * Current format (written by `encryptCard`):
 *   "v2:<keyVersion>:<iv base64>:<authTag base64>:<ciphertext base64>"
 *   AES-256-GCM, random 12-byte IV per record, 16-byte auth tag.
 *
 * Legacy format (written before v2, never by new code):
 *   "<iv hex>:<ciphertext hex>" — AES-256-CBC, unauthenticated, key = sha256(raw secret).
 *   Readable ONLY when CARD_LEGACY_ENCRYPTION_KEY is explicitly set. Otherwise it is unreadable.
 *
 * Keys come only from env vars. There is no fallback to NEXTAUTH_SECRET or any literal:
 *   CARD_ENCRYPTION_KEY            32 bytes, base64 (44 chars) or hex (64 chars). Required to encrypt/decrypt v2.
 *   CARD_ENCRYPTION_KEY_VERSION    positive integer, default 1. Stored in every record.
 *   CARD_ENCRYPTION_KEY_PREVIOUS   optional old key, accepted for decrypt only during rotation.
 *   CARD_ENCRYPTION_KEY_PREVIOUS_VERSION  its version (required if the previous key is set).
 *   CARD_LEGACY_ENCRYPTION_KEY     optional raw secret for legacy CBC rows (migration only).
 *
 * Errors never include key material or card data. Callers should treat CardCryptoError as a
 * fail-closed signal (refuse to save or charge a saved card).
 */

const V2_PREFIX = "v2:";
const GCM_IV_BYTES = 12;
const GCM_TAG_BYTES = 16;

export type CardCryptoErrorCode =
  | "KEY_MISSING"
  | "KEY_INVALID"
  | "KEY_VERSION_INVALID"
  | "KEY_VERSION_UNKNOWN"
  | "FORMAT_INVALID"
  | "DECRYPT_FAILED"
  | "LEGACY_KEY_MISSING";

export class CardCryptoError extends Error {
  readonly code: CardCryptoErrorCode;
  constructor(code: CardCryptoErrorCode, message: string) {
    super(message);
    this.name = "CardCryptoError";
    this.code = code;
  }
}

type KeyEntry = { version: number; key: Buffer };

function parseKey(raw: string, label: string): Buffer {
  const value = raw.trim();
  if (/^[0-9a-fA-F]{64}$/.test(value)) return Buffer.from(value, "hex");
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    const buf = Buffer.from(value, "base64");
    if (buf.length === 32) return buf;
  }
  throw new CardCryptoError("KEY_INVALID", `${label} must be 32 bytes encoded as base64 or hex`);
}

function parseVersion(raw: string | undefined, label: string): number {
  const n = Number(raw ?? "1");
  if (!Number.isInteger(n) || n < 1 || n > 9999) {
    throw new CardCryptoError("KEY_VERSION_INVALID", `${label} must be an integer between 1 and 9999`);
  }
  return n;
}

function currentKey(): KeyEntry {
  const raw = process.env.CARD_ENCRYPTION_KEY;
  if (!raw || !raw.trim()) {
    throw new CardCryptoError("KEY_MISSING", "CARD_ENCRYPTION_KEY is not set; saved cards cannot be stored or read");
  }
  return {
    version: parseVersion(process.env.CARD_ENCRYPTION_KEY_VERSION, "CARD_ENCRYPTION_KEY_VERSION"),
    key: parseKey(raw, "CARD_ENCRYPTION_KEY"),
  };
}

function previousKey(): KeyEntry | null {
  const raw = process.env.CARD_ENCRYPTION_KEY_PREVIOUS;
  if (!raw || !raw.trim()) return null;
  return {
    version: parseVersion(process.env.CARD_ENCRYPTION_KEY_PREVIOUS_VERSION, "CARD_ENCRYPTION_KEY_PREVIOUS_VERSION"),
    key: parseKey(raw, "CARD_ENCRYPTION_KEY_PREVIOUS"),
  };
}

/** Version of the key used for new writes. Throws KEY_MISSING / KEY_INVALID when unconfigured. */
export function currentCardKeyVersion(): number {
  return currentKey().version;
}

/** True when the stored value is in the current authenticated format. */
export function isCurrentCardCiphertext(stored: string): boolean {
  return stored.startsWith(V2_PREFIX);
}

/** Key version recorded in a v2 ciphertext, or null for legacy/unknown formats. */
export function cardCiphertextKeyVersion(stored: string): number | null {
  if (!isCurrentCardCiphertext(stored)) return null;
  const n = Number(stored.split(":")[1]);
  return Number.isInteger(n) ? n : null;
}

/** Masked, non-secret last four digits. Safe to store and return. */
export function cardLast4(pan: string): string {
  return pan.replace(/\s/g, "").slice(-4);
}

/** Detect card brand from the BIN. */
export function detectCardType(cardNumber: string): string {
  const n = cardNumber.replace(/\s/g, "");
  if (/^4/.test(n)) return "visa";
  if (/^5[1-5]/.test(n) || /^2[2-7]/.test(n)) return "mastercard";
  if (/^3[47]/.test(n)) return "amex";
  if (/^9792/.test(n) || /^65/.test(n)) return "troy";
  if (/^6/.test(n)) return "discover";
  return "unknown";
}

/** Masked display string. Never includes more than the last four digits. */
export function maskCardNumber(cardNumber: string): string {
  return "**** **** **** " + cardLast4(cardNumber);
}

export function encryptCard(plain: string): string {
  const { version, key } = currentKey();
  const iv = crypto.randomBytes(GCM_IV_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv, { authTagLength: GCM_TAG_BYTES });
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    `v2`,
    String(version),
    iv.toString("base64"),
    tag.toString("base64"),
    ciphertext.toString("base64"),
  ].join(":");
}

function decryptV2(stored: string): string {
  const parts = stored.split(":");
  if (parts.length !== 5 || parts[0] !== "v2") {
    throw new CardCryptoError("FORMAT_INVALID", "Stored card ciphertext has an invalid format");
  }
  const version = Number(parts[1]);
  const current = currentKey();
  let entry: KeyEntry | null = null;
  if (version === current.version) entry = current;
  else {
    const prev = previousKey();
    if (prev && prev.version === version) entry = prev;
  }
  if (!entry) {
    throw new CardCryptoError("KEY_VERSION_UNKNOWN", `No key configured for card key version ${version}`);
  }
  const iv = Buffer.from(parts[2], "base64");
  const tag = Buffer.from(parts[3], "base64");
  const ciphertext = Buffer.from(parts[4], "base64");
  if (iv.length !== GCM_IV_BYTES || tag.length !== GCM_TAG_BYTES) {
    throw new CardCryptoError("FORMAT_INVALID", "Stored card ciphertext has an invalid IV or tag");
  }
  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", entry.key, iv, { authTagLength: GCM_TAG_BYTES });
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    throw new CardCryptoError("DECRYPT_FAILED", "Stored card failed authentication");
  }
}

function decryptLegacy(stored: string): string {
  const raw = process.env.CARD_LEGACY_ENCRYPTION_KEY;
  if (!raw || !raw.trim()) {
    throw new CardCryptoError("LEGACY_KEY_MISSING", "Legacy card row cannot be read: CARD_LEGACY_ENCRYPTION_KEY is not set");
  }
  const [ivHex, dataHex] = stored.split(":");
  if (!ivHex || !dataHex) {
    throw new CardCryptoError("FORMAT_INVALID", "Legacy card ciphertext has an invalid format");
  }
  try {
    const key = crypto.createHash("sha256").update(raw).digest();
    const decipher = crypto.createDecipheriv("aes-256-cbc", key, Buffer.from(ivHex, "hex"));
    return Buffer.concat([decipher.update(Buffer.from(dataHex, "hex")), decipher.final()]).toString("utf8");
  } catch {
    throw new CardCryptoError("DECRYPT_FAILED", "Legacy card row could not be decrypted with CARD_LEGACY_ENCRYPTION_KEY");
  }
}

/** Decrypts a stored card number (v2, or legacy when CARD_LEGACY_ENCRYPTION_KEY is set). */
export function decryptCard(stored: string): string {
  return isCurrentCardCiphertext(stored) ? decryptV2(stored) : decryptLegacy(stored);
}
