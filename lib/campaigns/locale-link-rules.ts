// Pure helpers for per-locale campaign links. No Prisma or Next imports, so they can be unit-tested directly.
import { miaPath } from "@/lib/minbar/routes";

export const LOCALE_SLUG_MAX_LENGTH = 80;

// Lowercase letters (any script, so Arabic works), digits, and single dashes between them.
const LOCALE_SLUG_RE = /^[\p{Ll}\p{Lo}\p{N}]+(?:-[\p{Ll}\p{Lo}\p{N}]+)*$/u;

export type LocaleSlugResult = { ok: true; slug: string } | { ok: false; error: string };

/** Validates a per-locale URL slug. Does not lowercase input: uppercase is rejected, not silently changed. */
export function validateLocaleSlug(raw: unknown): LocaleSlugResult {
  if (typeof raw !== "string") return { ok: false, error: "slug must be a string" };
  const slug = raw.trim();
  if (!slug) return { ok: false, error: "slug is required" };
  if (slug.length > LOCALE_SLUG_MAX_LENGTH) return { ok: false, error: `slug must be at most ${LOCALE_SLUG_MAX_LENGTH} characters` };
  if (slug !== slug.toLowerCase()) return { ok: false, error: "slug must be lowercase" };
  if (!LOCALE_SLUG_RE.test(slug)) return { ok: false, error: "slug may only contain letters, digits and single dashes, without leading or trailing dashes" };
  return { ok: true, slug };
}

export type LocaleLink = { locale: string; slug: string | null; url: string | null };

/**
 * One link per locale: the locale's own slug when set, otherwise the campaign's base slug
 * (the same fallback the public site uses). `url` is null when neither exists.
 */
export function buildLocaleLinks(
  baseSlug: string | null | undefined,
  translations: ReadonlyArray<{ locale: string; slug?: string | null }>,
  locales: readonly string[],
): LocaleLink[] {
  return locales.map((locale) => {
    const own = translations.find((t) => t.locale === locale)?.slug?.trim();
    const base = baseSlug?.trim();
    const slug = own || base || null;
    return { locale, slug, url: slug ? miaPath("projectDetail", locale, slug) : null };
  });
}
