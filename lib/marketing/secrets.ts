/**
 * Helpers for handling marketing platform connection secrets safely.
 *
 * Rules:
 *   - Raw secret values never leave the server. GET responses only carry a
 *     masked preview built by `maskSecret`.
 *   - PATCH/POST handlers must not overwrite a stored secret with an empty
 *     string. Use `applySecretField` to merge incoming values into a Prisma
 *     update payload — empty strings are ignored unless `clear_<field>` is
 *     true in the incoming body.
 *   - `applySecretField` encrypts every non-empty value before it is placed in
 *     the payload (AES-256-GCM). Callers must treat MarketingSecretError as
 *     fail-closed: refuse to store the secret.
 *   - AuditLog entries must never include raw secrets — call
 *     `redactSecretsFromMetadata` before passing metadata to `writeAuditLog`.
 *
 * Encryption format (written by `encryptSecretValue`):
 *   "v1:<keyVersion>:<iv base64>:<authTag base64>:<ciphertext base64>"
 *   AES-256-GCM, random 12-byte IV per value, 16-byte auth tag. Same style as lib/card-crypto.ts.
 *
 * Keys come only from env vars. There is no fallback to NEXTAUTH_SECRET or any literal:
 *   MARKETING_SECRET_KEY               32 bytes, base64 (44 chars) or hex (64 chars). Required to store secrets.
 *   MARKETING_SECRET_KEY_VERSION       positive integer, default 1. Stored in every value.
 *   MARKETING_SECRET_KEY_PREVIOUS      optional old key, accepted for decrypt only during rotation.
 *   MARKETING_SECRET_KEY_PREVIOUS_VERSION  its version (required if the previous key is set).
 *   MARKETING_SECRET_LEGACY_PLAINTEXT  set to "true" to read rows written before encryption existed.
 *                                      Those rows are plaintext, so no key applies; this flag is the
 *                                      explicit opt-in for reading them. Off by default.
 *
 * Errors never include key material or secret values.
 */
import crypto from "crypto";

const V1_PREFIX = "v1:";
const GCM_IV_BYTES = 12;
const GCM_TAG_BYTES = 16;

export type MarketingSecretErrorCode =
  | "KEY_MISSING"
  | "KEY_INVALID"
  | "KEY_VERSION_INVALID"
  | "KEY_VERSION_UNKNOWN"
  | "FORMAT_INVALID"
  | "DECRYPT_FAILED"
  | "LEGACY_PLAINTEXT_DISABLED";

export class MarketingSecretError extends Error {
  readonly code: MarketingSecretErrorCode;
  constructor(code: MarketingSecretErrorCode, message: string) {
    super(message);
    this.name = "MarketingSecretError";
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
  throw new MarketingSecretError("KEY_INVALID", `${label} must be 32 bytes encoded as base64 or hex`);
}

function parseVersion(raw: string | undefined, label: string): number {
  const n = Number(raw ?? "1");
  if (!Number.isInteger(n) || n < 1 || n > 9999) {
    throw new MarketingSecretError("KEY_VERSION_INVALID", `${label} must be an integer between 1 and 9999`);
  }
  return n;
}

function currentKey(): KeyEntry {
  const raw = process.env.MARKETING_SECRET_KEY;
  if (!raw || !raw.trim()) {
    throw new MarketingSecretError("KEY_MISSING", "MARKETING_SECRET_KEY is not set; marketing secrets cannot be stored or read");
  }
  return {
    version: parseVersion(process.env.MARKETING_SECRET_KEY_VERSION, "MARKETING_SECRET_KEY_VERSION"),
    key: parseKey(raw, "MARKETING_SECRET_KEY"),
  };
}

function previousKey(): KeyEntry | null {
  const raw = process.env.MARKETING_SECRET_KEY_PREVIOUS;
  if (!raw || !raw.trim()) return null;
  return {
    version: parseVersion(process.env.MARKETING_SECRET_KEY_PREVIOUS_VERSION, "MARKETING_SECRET_KEY_PREVIOUS_VERSION"),
    key: parseKey(raw, "MARKETING_SECRET_KEY_PREVIOUS"),
  };
}

/** True when a stored value is in the encrypted format. */
export function isEncryptedSecret(stored: string): boolean {
  return stored.startsWith(V1_PREFIX);
}

/** Encrypt one secret value for storage. Throws MarketingSecretError when no key is configured. */
export function encryptSecretValue(plain: string): string {
  const { version, key } = currentKey();
  const iv = crypto.randomBytes(GCM_IV_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv, { authTagLength: GCM_TAG_BYTES });
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    "v1",
    String(version),
    iv.toString("base64"),
    tag.toString("base64"),
    ciphertext.toString("base64"),
  ].join(":");
}

function decryptV1(stored: string): string {
  const parts = stored.split(":");
  if (parts.length !== 5 || `${parts[0]}:` !== V1_PREFIX) {
    throw new MarketingSecretError("FORMAT_INVALID", "Stored marketing secret has an invalid format");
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
    throw new MarketingSecretError("KEY_VERSION_UNKNOWN", `No key configured for marketing secret key version ${version}`);
  }
  const iv = Buffer.from(parts[2], "base64");
  const tag = Buffer.from(parts[3], "base64");
  const ciphertext = Buffer.from(parts[4], "base64");
  if (iv.length !== GCM_IV_BYTES || tag.length !== GCM_TAG_BYTES) {
    throw new MarketingSecretError("FORMAT_INVALID", "Stored marketing secret has an invalid IV or tag");
  }
  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", entry.key, iv, { authTagLength: GCM_TAG_BYTES });
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    throw new MarketingSecretError("DECRYPT_FAILED", "Stored marketing secret failed authentication");
  }
}

/**
 * Decrypt a stored value for server-side use (sync adapters, outbound API calls).
 * Never send the result to a client. Plaintext legacy values are returned only when
 * MARKETING_SECRET_LEGACY_PLAINTEXT=true; otherwise this throws.
 */
export function decryptSecretValue(stored: string): string {
  if (isEncryptedSecret(stored)) return decryptV1(stored);
  if (process.env.MARKETING_SECRET_LEGACY_PLAINTEXT === "true") return stored;
  throw new MarketingSecretError(
    "LEGACY_PLAINTEXT_DISABLED",
    "Plaintext marketing secret found; run the encrypt script or set MARKETING_SECRET_LEGACY_PLAINTEXT=true",
  );
}

/** Null-safe read for a stored column value. */
export function readStoredSecret(stored: string | null | undefined): string | null {
  if (stored == null || stored === "") return null;
  return decryptSecretValue(stored);
}

/** Field names that hold secret material. */
export const SECRET_FIELDS = [
  "accessToken",
  "refreshToken",
  "authToken",
  "appSecret",
  "clientSecret",
  "developerToken",
  "apiSecret",
] as const;

export type SecretFieldName = (typeof SECRET_FIELDS)[number];

export function isSecretField(name: string): name is SecretFieldName {
  return (SECRET_FIELDS as readonly string[]).includes(name);
}

/**
 * Mask a secret value for display. Only the last four characters of a plaintext value are shown.
 *   null/empty, encrypted, or <= 12 chars  → "•••"
 *   else                                    → "…<last4>"
 * Ciphertext reveals no characters at all.
 */
export function maskSecret(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (isEncryptedSecret(trimmed)) return "•••";
  if (trimmed.length <= 12) return "•••";
  return `…${trimmed.slice(-4)}`;
}

/**
 * Project secret fields into masked previews so the row can safely be sent
 * to the client. Each secret field becomes `<field>Masked` and the raw value
 * is omitted from the output.
 */
export function maskSecretFields<T extends Record<string, unknown>>(
  row: T
): Omit<T, SecretFieldName> & Record<`${SecretFieldName}Masked`, string | null> &
  Record<`${SecretFieldName}Present`, boolean> {
  const out: Record<string, unknown> = { ...row };
  for (const f of SECRET_FIELDS) {
    const raw = typeof row[f] === "string" ? (row[f] as string) : null;
    delete out[f];
    out[`${f}Masked`] = maskSecret(raw);
    out[`${f}Present`] = !!raw && raw.length > 0;
  }
  return out as Omit<T, SecretFieldName> &
    Record<`${SecretFieldName}Masked`, string | null> &
    Record<`${SecretFieldName}Present`, boolean>;
}

/**
 * Merge an incoming secret value into a Prisma update payload. The caller
 * passes the field name + the incoming body value + an optional explicit
 * "clear" flag.
 *
 *   - undefined  →  no change (field omitted from payload)
 *   - empty ""   →  no change (we never blow away a stored secret silently)
 *   - non-empty  →  field set to the encrypted value (throws MarketingSecretError
 *                   if MARKETING_SECRET_KEY is missing or invalid)
 *   - clear:true →  field explicitly cleared (set to null)
 */
export function applySecretField(
  target: Record<string, unknown>,
  field: SecretFieldName,
  value: unknown,
  options: { clear?: boolean } = {}
): void {
  if (options.clear) {
    target[field] = null;
    return;
  }
  if (value == null) return;
  if (typeof value !== "string") return;
  const trimmed = value.trim();
  if (trimmed.length === 0) return;
  // Don't accept the masked preview as a new value — it would silently corrupt
  // the stored secret. `•••`, `…wxyz` and legacy `xxxx…yyyy` are sentinels we recognize here.
  if (/^•+$/.test(trimmed) || /^…[A-Za-z0-9_-]{4}$/.test(trimmed) || /^[A-Za-z0-9_-]{4}…[A-Za-z0-9_-]{4}$/.test(trimmed)) {
    return;
  }
  target[field] = encryptSecretValue(trimmed);
}

/**
 * Strip secret-looking keys from a metadata object before passing it to
 * AuditLog. Defensive — even though we never intentionally include secrets,
 * a single bug shouldn't leak credentials into the activity log.
 */
export function redactSecretsFromMetadata(
  meta: Record<string, unknown> | null | undefined
): Record<string, unknown> {
  if (!meta) return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (isSecretField(k)) continue;
    if (/auth|secret|token|password|api[_-]?key/i.test(k)) continue;
    out[k] = v;
  }
  return out;
}
