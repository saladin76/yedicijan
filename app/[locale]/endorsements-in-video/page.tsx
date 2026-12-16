import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LOCALE_SEO, buildPageMetadata } from "@/lib/seo";
import type { Locale } from "@/lib/seo";
import { listPublishedVideos } from "@/lib/minbar/library-read";
import VideoGridPage from "@/components/minbar/library/VideoGridPage";

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const seo = LOCALE_SEO[locale as Locale] ?? LOCALE_SEO.en;
  const t = await getTranslations({ locale, namespace: "library" });
  return buildPageMetadata(locale, {
    title: t("endorsementsVideoTitle"),
    description: t("endorsementsVideoLead"),
    path: "/endorsements-in-video",
    keywords: seo.keywords,
  });
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "library" });
  const videos = await listPublishedVideos(locale, "ENDORSEMENT");
  return <VideoGridPage videos={videos} title={t("endorsementsVideoTitle")} lead={t("endorsementsVideoLead")} />;
}
