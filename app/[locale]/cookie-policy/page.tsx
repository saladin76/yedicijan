import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LOCALE_SEO, buildPageMetadata } from "@/lib/seo";
import type { Locale } from "@/lib/seo";
import LegalPage, { type LegalSection } from "@/components/minbar/legal/LegalPage";

interface Props {
  params: Promise<{ locale: string }>;
}

const SECTIONS: readonly LegalSection[] = [
  { id: "what", headingKey: "cwWhatH", bodyKey: "cwWhatP", icon: "cookie" },
  { id: "types", headingKey: "cwTypesH", bodyKey: "cwTypesP", icon: "file" },
  { id: "control", headingKey: "cwControlH", bodyKey: "cwControlP", icon: "sliders" },
];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const seo = LOCALE_SEO[locale as Locale] ?? LOCALE_SEO.en;
  const t = await getTranslations({ locale, namespace: "legal" });
  return buildPageMetadata(locale, {
    title: t("cookiesTitle"),
    description: t("cwWhatP"),
    path: "/cookie-policy",
    keywords: seo.keywords,
  });
}

export default async function CookiePolicyPage({ params }: Props) {
  const { locale } = await params;
  return <LegalPage locale={locale} titleKey="cookiesTitle" sections={SECTIONS} />;
}
