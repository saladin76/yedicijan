import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { RamadanRoute, ramadanMetadata } from "@/lib/ramadan/page-shared";

interface Props {
  params: Promise<{ locale: string }>;
}

const ALLOWED_LOCALE = "tr";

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
