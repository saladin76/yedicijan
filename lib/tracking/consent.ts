/**
 * Minimal first-party consent state for analytics and marketing tags.
 *
 * The repo had no consent mechanism before this file. Rules:
 *   - Default is DENIED for every category. Nothing loads without an explicit saved choice.
 *   - The choice lives in the first-party cookie `yc_consent`:
 *       "v1.<analytics 0|1>.<marketing 0|1>.<decidedAt unix seconds>"
 *     Anything that does not match this exact shape is treated as "no choice".
 *   - Categories: "analytics" (GA4, Microsoft Clarity, Vercel Analytics, server event relay)
 *     and "marketing" (Meta Pixel, TikTok Pixel, X Pixel).
 *   - saveConsent() writes the cookie and notifies subscribers so loaders react without a reload.
 *
 * There is no consent banner in this repo yet. The site owner must build one that calls saveConsent().
 */
import { useSyncExternalStore } from "react";

export const CONSENT_COOKIE_NAME = "yc_consent";
export const CONSENT_CHANGE_EVENT = "yc:consent-change";
const CONSENT_MAX_AGE_SECONDS = 60 * 60 * 24 * 180;
const CONSENT_FORMAT = /^v1\.([01])\.([01])\.(\d{1,12})$/;

export type ConsentCategory = "analytics" | "marketing";

export type ConsentState = {
  analytics: boolean;
  marketing: boolean;
  /** Unix seconds of the saved choice, or null when no explicit choice exists. */
  decidedAt: number | null;
};

export const DENIED_CONSENT: Readonly<ConsentState> = Object.freeze({
  analytics: false,
  marketing: false,
  decidedAt: null,
});

/** Pure: parse a cookie value. Anything malformed or missing is DENIED. */
export function parseConsentValue(raw: string | null | undefined): ConsentState {
  if (!raw) return { ...DENIED_CONSENT };
  const match = CONSENT_FORMAT.exec(raw.trim());
  if (!match) return { ...DENIED_CONSENT };
  return { analytics: match[1] === "1", marketing: match[2] === "1", decidedAt: Number(match[3]) };
}

/** Pure: serialize an explicit choice into the cookie value. */
export function serializeConsentValue(
  choice: { analytics: boolean; marketing: boolean },
  decidedAtSeconds: number,
): string {
  return `v1.${choice.analytics ? 1 : 0}.${choice.marketing ? 1 : 0}.${Math.floor(decidedAtSeconds)}`;
}

/** Pure: true only when an explicit saved choice grants the category. */
export function hasConsent(state: ConsentState, category: ConsentCategory): boolean {
  return state.decidedAt !== null && state[category] === true;
}

/** Pure: true when either category is granted. */
export function hasAnyConsent(state: ConsentState): boolean {
  return hasConsent(state, "analytics") || hasConsent(state, "marketing");
}

/** Pure: read one named cookie from a document.cookie-style string. */
export function readCookieFromString(cookieString: string, name: string): string | undefined {
  for (const part of cookieString.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return undefined;
}

/** Raw consent cookie value in the browser, or null. Server and non-browser contexts get null. */
export function readRawConsentCookie(): string | null {
  if (typeof document === "undefined") return null;
  return readCookieFromString(document.cookie, CONSENT_COOKIE_NAME) ?? null;
}

/** Current consent state in the browser. DENIED on the server or without a saved choice. */
export function readConsent(): ConsentState {
  return parseConsentValue(readRawConsentCookie());
}

/** Save an explicit choice (both categories, granted or denied) and notify subscribers. */
export function saveConsent(choice: { analytics: boolean; marketing: boolean }): void {
  if (typeof document === "undefined") return;
  const value = serializeConsentValue(choice, Date.now() / 1000);
  const secure = typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE_NAME}=${value}; Path=/; Max-Age=${CONSENT_MAX_AGE_SECONDS}; SameSite=Lax${secure}`;
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CONSENT_CHANGE_EVENT));
}

/** Subscribe to consent changes. Returns the unsubscribe function. */
export function subscribeConsent(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(CONSENT_CHANGE_EVENT, listener);
  return () => window.removeEventListener(CONSENT_CHANGE_EVENT, listener);
}

/**
 * React hook: the raw consent cookie value, re-rendered on change. Returns a primitive so
 * useSyncExternalStore stays stable; parse it with parseConsentValue.
 */
export function useRawConsent(): string | null {
  return useSyncExternalStore(subscribeConsent, readRawConsentCookie, () => null);
}
