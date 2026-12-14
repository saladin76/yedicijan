/**
 * Hashed identifiers for browser ad and analytics tags.
 *
 * Third-party tags (GA4 via gtag, TikTok identify) receive SHA-256 digests of
 * normalized values, never the raw email, phone or external id. Hashing uses
 * WebCrypto, which is async. A missing digest means "do not send": when
 * WebCrypto is unavailable (for example an insecure origin) nothing is sent.
 */

export type HashedUserIdentifiers = {
  email?: string;
  phone?: string;
  external_id?: string;
};

export type RawUserIdentifiers = {
  email?: string | null;
  phone?: string | null;
  external_id?: string | null;
};

/** Trimmed, lowercased email, or null when the value is not an email address. */
export function normalizeEmailForHash(value: string | null | undefined): string | null {
  const v = String(value ?? "").trim().toLowerCase();
  return v.includes("@") ? v : null;
}

/** Digits only (E.164 without the plus sign), or null when too short to be a phone number. */
export function normalizePhoneForHash(value: string | null | undefined): string | null {
  const digits = String(value ?? "").replace(/\D/g, "");
  return digits.length >= 7 ? digits : null;
}

export function normalizeExternalIdForHash(value: string | null | undefined): string | null {
  const v = String(value ?? "").trim();
  return v ? v : null;
}

/** Lowercase hex SHA-256 of a UTF-8 string, or null when WebCrypto is unavailable. */
export async function sha256Hex(value: string): Promise<string | null> {
  const subtle = typeof globalThis !== "undefined" ? globalThis.crypto?.subtle : undefined;
  if (!subtle) return null;
  const digest = await subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Hash each identifier that normalizes to a usable value. Never returns raw input. */
export async function hashUserIdentifiers(input: RawUserIdentifiers): Promise<HashedUserIdentifiers> {
  const out: HashedUserIdentifiers = {};
  const email = normalizeEmailForHash(input.email);
  const phone = normalizePhoneForHash(input.phone);
  const externalId = normalizeExternalIdForHash(input.external_id);
  if (email) {
    const h = await sha256Hex(email);
    if (h) out.email = h;
  }
  if (phone) {
    const h = await sha256Hex(phone);
    if (h) out.phone = h;
  }
  if (externalId) {
    const h = await sha256Hex(externalId);
    if (h) out.external_id = h;
  }
  return out;
}
