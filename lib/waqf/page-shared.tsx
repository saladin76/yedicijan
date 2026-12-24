import type { Metadata } from "next";
import { LOCALE_SEO, buildPageMetadata, buildHreflang } from "@/lib/seo";
import type { Locale } from "@/lib/seo";
import { waqfPathForLocale } from "./config";
import WaqfPageContent from "@/app/[locale]/waqf/_components/WaqfPageContent";

/**
 * Shared body for the waqf page's two locale routes: Turkish at /tr/vakif, every
 * other language at /waqf. Each folder's page.tsx checks its own locale first, so a
 * visitor on the wrong segment for their language gets notFound() from the folder.
 */
export async function waqfMetadata(locale: string): Promise<Metadata> {
  // Same JSON the client uses; read directly so metadata needs no next-intl server config.
  const messages = (await import(`@/i18n/messages/${locale}.json`).catch(() => import("@/i18n/messages/ar.json")))
    .default as Record<string, Record<string, string>>;
  const t = (k: string) => messages["Waqf"]?.[k] ?? "";
  const seo = LOCALE_SEO[locale as Locale] ?? LOCALE_SEO.en;
  return buildPageMetadata(locale, {
    title: t("metaTitle"),
    description: t("metaDescription"),
    path: waqfPathForLocale(locale),
    keywords: seo.keywords,
    // Each language is listed at its own path, so Turkish is announced as /tr/vakif
    // rather than /tr/waqf, which only redirects here.
    alternates: buildHreflang(waqfPathForLocale(locale), locale, waqfPathForLocale),
  });
}

export function WaqfRoute() {
  return <WaqfPageContent />;
}
