import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { RamadanRoute, ramadanMetadata } from "@/lib/ramadan/page-shared";

interface Props {
  params: Promise<{ locale: string }>;
}

// Every locale except ar (رمضان) and tr (ramazan) is served here.
const EXCLUDED_LOCALES = ["ar", "tr"];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (EXCLUDED_LOCALES.includes(locale)) return {};
  return ramadanMetadata(locale);
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  if (EXCLUDED_LOCALES.includes(locale)) notFound();
  return <RamadanRoute locale={locale} />;
}
