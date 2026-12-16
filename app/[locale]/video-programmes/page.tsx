import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LOCALE_SEO, buildPageMetadata } from "@/lib/seo";
import type { Locale } from "@/lib/seo";
import { listPublishedPlaylists } from "@/lib/minbar/library-read";
import ProgramsPage from "@/components/minbar/library/ProgramsPage";

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const seo = LOCALE_SEO[locale as Locale] ?? LOCALE_SEO.en;
  const t = await getTranslations({ locale, namespace: "library" });
  return buildPageMetadata(locale, {
    title: t("programsTitle"),
    description: t("programsLead"),
    path: "/video-programmes",
    keywords: seo.keywords,
  });
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "library" });
  const playlists = await listPublishedPlaylists(locale);
  return <ProgramsPage playlists={playlists} title={t("programsTitle")} lead={t("programsLead")} />;
}
