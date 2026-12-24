import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { WaqfRoute, waqfMetadata } from "@/lib/waqf/page-shared";

interface Props {
  params: Promise<{ locale: string }>;
}

// Turkish only: every other language keeps /waqf.
const ONLY_LOCALE = "tr";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (locale !== ONLY_LOCALE) return {};
  return waqfMetadata(locale);
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  if (locale !== ONLY_LOCALE) notFound();
  return <WaqfRoute />;
}
