"use client";

import { useLayoutEffect } from "react";
import { usePathname } from "next/navigation";
import Clarity from "@microsoft/clarity";
import { isPublicAnalyticsPath } from "@/lib/tracking/private-path";
import { isMeasurementHost } from "@/lib/tracking/measurement-host";

/**
 * Microsoft Clarity loader (official SDK).
 *
 * Why it loads here rather than through GTM
 * -----------------------------------------
 * GTM is deferred until the first interaction or an idle moment (DeferredGTM.tsx). Paid traffic
 * that bounces in two to four seconds never gave GTM the chance to fire, so recordings either did
 * not exist or began as the tab was closing — the "Page hidden 00:01" pattern. Loading it here
 * means the session is recorded from the first paint.
 *
 * Where it must NOT record (ported from Minber al-Aqsa)
 * ----------------------------------------------------
 * The recorder used to start once at the root layout and then follow the visitor everywhere,
 * including the dashboard, the sign-in pages, a donor's profile and the receipt and result pages
 * — screens that carry donor names, e-mail addresses, amounts and donation ids. It now runs only
 * on public pages of the production site, stops itself the moment a visit moves to a private one,
 * and honours a browser's own do-not-track and an explicit analytics refusal.
 *
 * Operational note: if the GTM container still has a Clarity tag, remove it, or every page is
 * recorded twice.
 *
 * This component is rendered by the root document, so it may use `usePathname` but never
 * `useSearchParams`: that one opts every prerendered page out of static generation, and the build
 * then fails on the pages Next renders ahead of time (/auth/error, /dashboard/ads and others).
 * The query string is read from `window.location` instead, which this file already does.
 */

const DEFAULT_CLARITY_PROJECT_ID = "u614k028k2";

declare global {
  interface Window {
    __clarityInitialized?: boolean;
    __claritySuspended?: boolean;
    clarity?: (...args: unknown[]) => void;
  }
}

/** The visitor's own refusal, however it is expressed. */
function privacyAllowsRecorder(): boolean {
  if (typeof navigator === "undefined") return false;
  const signals = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (signals.globalPrivacyControl === true || navigator.doNotTrack === "1") return false;
  const cookie = typeof document === "undefined" ? "" : document.cookie;
  return !/(?:^|;\s*)(?:analytics_consent|tracking_consent)=(?:denied|rejected|false|0)(?:;|$)/i.test(cookie);
}

/** The address as the browser actually has it, hash included. */
function liveHref(): string {
  return window.location.pathname + window.location.search + window.location.hash;
}

function recordingAllowedNow(): boolean {
  return isMeasurementHost(window.location.hostname)
    && isPublicAnalyticsPath(liveHref())
    && privacyAllowsRecorder();
}

function stopRecorder(): void {
  if (!window.__clarityInitialized || window.__claritySuspended) return;
  try { window.clarity?.("stop"); } catch { /* analytics must never break navigation */ }
  window.__claritySuspended = true;
}

export default function MicrosoftClarity() {
  const pathname = usePathname();

  /* A hash change never updates usePathname, and consent can be withdrawn without any
     navigation at all. Re-check on the events that can carry either. */
  useLayoutEffect(() => {
    const stopIfUnsafe = () => { if (!recordingAllowedNow()) stopRecorder(); };
    window.addEventListener("hashchange", stopIfUnsafe);
    window.addEventListener("focus", stopIfUnsafe);
    window.addEventListener("pageshow", stopIfUnsafe);
    window.addEventListener("analytics-consent-changed", stopIfUnsafe);
    document.addEventListener("visibilitychange", stopIfUnsafe);
    return () => {
      window.removeEventListener("hashchange", stopIfUnsafe);
      window.removeEventListener("focus", stopIfUnsafe);
      window.removeEventListener("pageshow", stopIfUnsafe);
      window.removeEventListener("analytics-consent-changed", stopIfUnsafe);
      document.removeEventListener("visibilitychange", stopIfUnsafe);
    };
  }, []);

  useLayoutEffect(() => {
    if (typeof window === "undefined") return;
    /* Router state and the live address can disagree for a moment during a client transition.
       Both must be public, so a private URL is never recorded on the strength of the stale one.
       `recordingAllowedNow` reads the live address, query string and hash included. */
    const allowed = recordingAllowedNow() && (!pathname || isPublicAnalyticsPath(pathname));

    if (!allowed) { stopRecorder(); return; }

    if (window.__clarityInitialized) {
      // Back on a public page after a private one: pick the recording up again.
      if (window.__claritySuspended) {
        try { window.clarity?.("start"); window.__claritySuspended = false; }
        catch { /* leave it stopped */ }
      }
      return;
    }

    const id = process.env.NEXT_PUBLIC_CLARITY_ID?.trim() || DEFAULT_CLARITY_PROJECT_ID;
    if (!id) return;
    try {
      Clarity.init(id);
      window.__clarityInitialized = true;
      window.__claritySuspended = false;
    } catch {
      // A recorder that fails to load must never affect a donation.
    }
  }, [pathname]);

  return null;
}
