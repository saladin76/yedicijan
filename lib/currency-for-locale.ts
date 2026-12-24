/**
 * The currency a visitor sees on their very first page view, chosen from the
 * language they arrived in.
 *
 * Someone reading the site in Turkish is almost certainly giving in lira, and a
 * page that opens in dollars makes them convert in their head before they can
 * judge whether a price is reasonable. The language is a better signal here than
 * the country, because a Turkish speaker abroad still gives in lira.
 *
 * This only fills in a default. It is consulted when there is no `?currency=` in
 * the URL and no currency cookie yet, so a visitor who has chosen a currency —
 * or shared a link carrying one — is never overridden. Country detection still
 * covers every other language.
 */
export const CURRENCY_BY_LOCALE: Readonly<Record<string, string>> = {
  tr: "TRY",
};

/** The default currency for a locale, or null to fall back to country detection. */
export function currencyForLocale(locale: string | null | undefined): string | null {
  if (!locale) return null;
  return CURRENCY_BY_LOCALE[locale] ?? null;
}

/** The locale at the start of a path, e.g. "/tr/vakif" → "tr". Null when absent. */
export function localeFromPath(pathname: string, supported: readonly string[]): string | null {
  const segment = pathname.split("/")[1];
  return segment && supported.includes(segment) ? segment : null;
}
