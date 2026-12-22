import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LOCALE_SEO, buildPageMetadata } from "@/lib/seo";
import type { Locale } from "@/lib/seo";
import { getRamadanData } from "./get-ramadan-data";
import { ramadanSlugForLocale } from "./constants";
import RamadanPageContent from "@/app/[locale]/_components/RamadanPageContent";

async function ramadanMessages(locale: string) {
  return (await import(`@/i18n/messages/${locale}.json`).catch(() => import("@/i18n/messages/ar.json")))
    .default as Record<string, Record<string, string>>;
}

export async function ramadanMetadata(locale: string): Promise<Metadata> {
  const messages = await ramadanMessages(locale);
  const t = (k: string) => messages["Ramadan"]?.[k] ?? "";
  const seo = LOCALE_SEO[locale as Locale] ?? LOCALE_SEO.en;
  return buildPageMetadata(locale, {
    title: t("metaTitle"),
    description: t("metaDescription"),
    path: `/${ramadanSlugForLocale(locale)}`,
    keywords: seo.keywords,
  });
}

/**
 * Shared body for the three locale-literal Ramadan-packages routes
 * (ar: /رمضان, tr: /ramazan, everyone else: /ramadan). Each folder's page.tsx
 * calls this after checking its own locale guard, so a visitor on the wrong
 * locale segment for their language still gets notFound() from the folder
 * itself rather than from here.
 */
export async function RamadanRoute({ locale }: { locale: string }) {
  const data = await getRamadanData(locale);
  const messages = await ramadanMessages(locale);
  const t = (k: string) => messages["Ramadan"]?.[k] ?? k;

  if (!data || data.regions.length === 0) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-6 text-center">
        <p className="text-lg text-soft">{t("comingSoon")}</p>
      </div>
    );
  }

  return (
    <RamadanPageContent
      data={data}
      labels={{
        heroTitle: t("heroTitle"),
        heroSubtitle: t("heroSubtitle"),
        itemsLabel: t("itemsLabel"),
        detailsShow: t("detailsShow"),
        detailsHide: t("detailsHide"),
        emptyBreakdown: t("emptyBreakdown"),
        donateButton: t("donateButton"),
        totalLabel: t("totalLabel"),
      }}
    />
  );
}

export { notFound };
