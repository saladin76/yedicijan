import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { RamadanRoute, ramadanMetadata } from "@/lib/ramadan/page-shared";

// The page reads its packages from the database and has an on/off switch in the dashboard.
// Without this it is prerendered once at build time, so the switch changes nothing until the
// next deploy — which is exactly what happened after the first seed. Sixty seconds matches
// the other database-backed public pages (campaigns, blog).
export const revalidate = 60;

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
