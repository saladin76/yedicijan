"use client";

import { useEffect, type ReactNode } from "react";
import {
  hasConsent,
  parseConsentValue,
  readConsent,
  subscribeConsent,
  useRawConsent,
  type ConsentCategory,
} from "@/lib/tracking/consent";

const GTM_ID = "GTM-MMNBQQWB";
const IDLE_DELAY_MS = 6000;
const CONVERSION_PATH_RE = /\/(success|donation-failed)(\/|$)/;

function isConversionPage(): boolean {
  return typeof window !== "undefined" && CONVERSION_PATH_RE.test(window.location.pathname);
}

/**
 * Renders children only after an explicit consent choice grants `category`.
 * Default is nothing rendered, so the child effects (scripts, listeners) never run.
 */
export function ConsentGate({ category, children }: { category: ConsentCategory; children: ReactNode }) {
  const raw = useRawConsent();
  return hasConsent(parseConsentValue(raw), category) ? <>{children}</> : null;
}

/**
 * GTM loads only after an explicit choice grants BOTH analytics and marketing: the GTM container
 * can carry any tag, including ad pixels, so either category alone is not enough. ContentSquare
 * starts with it and inherits the same gate.
 */
function gtmAllowed(): boolean {
  const state = readConsent();
  return hasConsent(state, "analytics") && hasConsent(state, "marketing");
}

export default function DeferredGTM() {
  useEffect(() => {
    const w = window as Window & { __gtmLoaded?: boolean; dataLayer?: unknown[] };
    if (w.__gtmLoaded) return;

    let loaded = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (timeoutId !== null) clearTimeout(timeoutId);
      window.removeEventListener("scroll", tryLoad);
      window.removeEventListener("pointerdown", tryLoad);
      window.removeEventListener("keydown", tryLoad);
      window.removeEventListener("touchstart", tryLoad);
    };

    // Runs on every trigger (idle, interaction, consent change). Does nothing without consent.
    const tryLoad = () => {
      if (loaded) return;
      if (!gtmAllowed()) return;
      loaded = true;
      w.__gtmLoaded = true;
      cleanup();
      unsubscribe();

      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });

      const script = document.createElement("script");
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`;
      document.head.appendChild(script);

      // ContentSquare (session analytics) used to load from the page head on every view,
      // ~170 KB before the page was usable. It now starts with GTM, after consent.
      const cs = document.createElement("script");
      cs.async = true;
      cs.src = "https://t.contentsquare.net/uxa/e81365186c19c.js";
      document.head.appendChild(cs);
    };

    // A consent grant later in the visit starts GTM straight away.
    const unsubscribe = subscribeConsent(tryLoad);

    // Conversion pages must not wait for scroll/idle. The donation success page
    // queues `donation_paid` in dataLayer and GTM needs to be available quickly
    // for Meta / Ads conversion tags, especially when donors close the tab fast.
    if (isConversionPage()) {
      tryLoad();
      return () => {
        cleanup();
        unsubscribe();
      };
    }

    timeoutId = setTimeout(tryLoad, IDLE_DELAY_MS);
    window.addEventListener("scroll", tryLoad, { passive: true, once: true });
    window.addEventListener("pointerdown", tryLoad, { once: true });
    window.addEventListener("keydown", tryLoad, { once: true });
    window.addEventListener("touchstart", tryLoad, { passive: true, once: true });

    return () => {
      cleanup();
      unsubscribe();
    };
  }, []);

  return null;
}
