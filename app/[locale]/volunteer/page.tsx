import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LOCALE_SEO, buildPageMetadata } from "@/lib/seo";
import type { Locale } from "@/lib/seo";
import VolunteerPage from "@/components/minbar/volunteer/VolunteerPage";

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const seo = LOCALE_SEO[locale as Locale] ?? LOCALE_SEO.en;
  const t = await getTranslations({ locale, namespace: "volunteer" });
  return buildPageMetadata(locale, {
    title: t("heroTitle"),
    description: t("heroSubtitle"),
    path: "/volunteer",
    keywords: seo.keywords,
  });
}

export default function Page() {
  return <VolunteerPage />;
}
