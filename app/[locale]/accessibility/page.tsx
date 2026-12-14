import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LOCALE_SEO, buildPageMetadata } from "@/lib/seo";
import type { Locale } from "@/lib/seo";
import LegalPage, { type LegalSection } from "@/components/minbar/legal/LegalPage";

interface Props {
  params: Promise<{ locale: string }>;
}

const SECTIONS: readonly LegalSection[] = [
  { id: "commitment", headingKey: "a11yCommitH", bodyKey: "a11yCommitP", icon: "accessibility" },
  { id: "measures", headingKey: "a11yMeasuresH", bodyKey: "a11yMeasuresP", icon: "sliders" },
  { id: "feedback", headingKey: "a11yFeedbackH", bodyKey: "a11yFeedbackP", icon: "mail" },
];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const seo = LOCALE_SEO[locale as Locale] ?? LOCALE_SEO.en;
  const t = await getTranslations({ locale, namespace: "legal" });
  return buildPageMetadata(locale, {
    title: t("a11yTitle"),
    description: t("a11yCommitP"),
    path: "/accessibility",
    keywords: seo.keywords,
  });
}

export default async function AccessibilityPage({ params }: Props) {
  const { locale } = await params;
  return <LegalPage locale={locale} titleKey="a11yTitle" sections={SECTIONS} />;
}
