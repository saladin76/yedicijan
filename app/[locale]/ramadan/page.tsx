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

// Every locale except tr (which keeps its own /ramazan folder) is served here. Arabic reaches
// this route through the /ar/رمضان rewrite in next.config.ts: Next builds a literal non-ASCII
// folder but leaves it out of routes-manifest.json, so /ar/رمضان answered 404 in production
// while /tr/ramazan and /en/ramadan worked. The canonical URL stays /ar/رمضان.
const EXCLUDED_LOCALES = ["tr"];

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
