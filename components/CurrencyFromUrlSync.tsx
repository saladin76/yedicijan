"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Cookies from "js-cookie";
import {
  isValidCurrencyParam,
  normalizeCurrencyParamToCookie,
} from "@/lib/currency-link";
import {
  currencyForLocale,
  localeFromPath,
  CURRENCY_SOURCE_COOKIE,
  CURRENCY_CHOSEN,
  CURRENCY_AUTOMATIC,
} from "@/lib/currency-for-locale";
import { SUPPORTED_LOCALES } from "@/lib/locales";

export const CURRENCY_COOKIE_UPDATED_EVENT = "app:currency-cookie-updated";

/** Lets client UI (e.g. `CurrencySelector`) react without a full page refresh. */
function dispatchCurrencyCookieUpdated(code: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(CURRENCY_COOKIE_UPDATED_EVENT, { detail: { code } })
  );
}

/**
 * Syncs `?currency=` from the URL into the `currency` cookie, then strips
 * the param from the URL so shared links apply the currency silently.
 * When there is no URL param, ensures a default cookie if none is set: the
 * language decides where it has its own currency (Turkish gives in lira), and
 * otherwise the dollar. The middleware normally gets there first, from the same
 * rule plus country detection; this is the fallback when it did not run.
 */
export function CurrencyFromUrlSync() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const raw = searchParams.get("currency");
    if (raw && isValidCurrencyParam(raw)) {
      const normalized = normalizeCurrencyParamToCookie(raw);
      Cookies.set("currency", normalized, { expires: 365 });
      // A link that carries a currency is deliberate, so it is kept like a choice.
      Cookies.set(CURRENCY_SOURCE_COOKIE, CURRENCY_CHOSEN, { expires: 365 });
      dispatchCurrencyCookieUpdated(normalized);

      // Strip ?currency= from the URL so it doesn't persist
      const params = new URLSearchParams(searchParams.toString());
      params.delete("currency");
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname);
      return;
    }
    if (!Cookies.get("currency")) {
      const fallback = currencyForLocale(localeFromPath(pathname, SUPPORTED_LOCALES)) ?? "USD";
      Cookies.set("currency", fallback, { expires: 365 });
      Cookies.set(CURRENCY_SOURCE_COOKIE, CURRENCY_AUTOMATIC, { expires: 365 });
      dispatchCurrencyCookieUpdated(fallback);
    }
  }, [searchParams, pathname, router]);

  return null;
}
