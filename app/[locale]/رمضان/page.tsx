import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { RamadanRoute, ramadanMetadata } from "@/lib/ramadan/page-shared";

interface Props {
  params: Promise<{ locale: string }>;
}

// This literal (Arabic) URL segment is reachable only for the ar locale;
// every other locale has its own folder (see ramazan/ and ramadan/).
const ALLOWED_LOCALE = "ar";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (locale !== ALLOWED_LOCALE) return {};
  return ramadanMetadata(locale);
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  if (locale !== ALLOWED_LOCALE) notFound();
  return <RamadanRoute locale={locale} />;
}
