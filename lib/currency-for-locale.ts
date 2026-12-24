/**
 * The currency a visitor sees on their very first page view, chosen from the
 * language they arrived in.
 *
 * Someone reading the site in Turkish is almost certainly giving in lira, and a
 * page that opens in dollars makes them convert in their head before they can
 * judge whether a price is reasonable. The language is a better signal here than
 * the country, because a Turkish speaker abroad still gives in lira.
 *
 * This only fills in a default. A visitor who picked a currency, or followed a
 * link carrying one, is never overridden: that is recorded in a second cookie,
 * `currency_src`, so an automatic choice can be revised later while a deliberate
 * one is left alone. Country detection still covers every other language.
 */

/** Says whether the `currency` cookie was chosen by the visitor or filled in for them. */
export const CURRENCY_SOURCE_COOKIE = "currency_src";
export const CURRENCY_CHOSEN = "user";
export const CURRENCY_AUTOMATIC = "auto";

/**
 * Whether an existing currency may be replaced by the one this language implies.
 *
 * Someone who opened the site in Arabic last week carries a currency that was
 * filled in for them, not chosen; arriving on a Turkish page, they should still
 * see lira. A cookie written before `currency_src` existed counts as automatic —
 * there is no record of a choice, and the alternative is a Turkish page that
 * never shows lira to anyone who has visited before.
 */
export function mayReplaceCurrency(source: string | null | undefined): boolean {
  return source !== CURRENCY_CHOSEN;
}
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
