import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LOCALE_SEO, buildPageMetadata } from "@/lib/seo";
import type { Locale } from "@/lib/seo";
import { listPublishedReports } from "@/lib/minbar/library-read";
import ReportsPage from "@/components/minbar/library/ReportsPage";

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const seo = LOCALE_SEO[locale as Locale] ?? LOCALE_SEO.en;
  const t = await getTranslations({ locale, namespace: "library" });
  return buildPageMetadata(locale, {
    title: t("reportsTitle"),
    description: t("reportsLead"),
    path: "/achievements-and-reports",
    keywords: seo.keywords,
  });
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "library" });
  const reports = await listPublishedReports(locale);
  return <ReportsPage reports={reports} title={t("reportsTitle")} lead={t("reportsLead")} />;
}
