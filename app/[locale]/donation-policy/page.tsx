import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LOCALE_SEO, buildPageMetadata } from "@/lib/seo";
import type { Locale } from "@/lib/seo";
import LegalPage, { type LegalSection } from "@/components/minbar/legal/LegalPage";

interface Props {
  params: Promise<{ locale: string }>;
}

const SECTIONS: readonly LegalSection[] = [
  { id: "purpose", headingKey: "donTracksH", bodyKey: "donTracksP", icon: "route" },
  { id: "receipts", headingKey: "donReceiptsH", bodyKey: "donReceiptsP", icon: "receipt" },
  { id: "refunds", headingKey: "donRefundsH", bodyKey: "donRefundsP", icon: "wallet" },
  { id: "execution", headingKey: "donExecH", bodyKey: "donExecP", icon: "heart" },
];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const seo = LOCALE_SEO[locale as Locale] ?? LOCALE_SEO.en;
  const t = await getTranslations({ locale, namespace: "legal" });
  return buildPageMetadata(locale, {
    title: t("donationTitle"),
    description: t("donTracksP"),
    path: "/donation-policy",
    keywords: seo.keywords,
  });
}

export default async function DonationPolicyPage({ params }: Props) {
  const { locale } = await params;
  return <LegalPage locale={locale} titleKey="donationTitle" sections={SECTIONS} />;
}
