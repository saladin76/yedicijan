import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { WaqfRoute, waqfMetadata } from "@/lib/waqf/page-shared";

interface Props {
  params: Promise<{ locale: string }>;
}

// Turkish has its own route, /tr/vakif; /tr/waqf redirects there (see next.config.ts).
const EXCLUDED_LOCALES = ["tr"];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (EXCLUDED_LOCALES.includes(locale)) return {};
  return waqfMetadata(locale);
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  if (EXCLUDED_LOCALES.includes(locale)) notFound();
  return <WaqfRoute />;
}
