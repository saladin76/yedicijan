import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import PageHero from "@/components/brand/PageHero";
import { SUPPORTED_LOCALES, localeDirection } from "@/lib/locales";
import type { SupportedLocale } from "@/lib/locales";
import { LOCALE_SEO, buildPageMetadata } from "@/lib/seo";
import type { Locale } from "@/lib/seo";
import { searchPublicContent } from "@/lib/minbar/public-search";
import type { PublicSearchItem } from "@/lib/minbar/public-search";

interface Props {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const seo = LOCALE_SEO[locale as Locale] ?? LOCALE_SEO.en;
  const t = await getTranslations({ locale, namespace: "Search" });
  return {
    ...buildPageMetadata(locale, {
      title: t("title"),
      description: seo.description,
      path: "/search",
    }),
    // Search result pages are not indexable; the links they point to are.
    robots: { index: false, follow: true },
  };
}

export default async function SearchPage({ params, searchParams }: Props) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  const safeLocale: SupportedLocale = (SUPPORTED_LOCALES as readonly string[]).includes(locale)
    ? (locale as SupportedLocale)
    : "ar";
  const q = (query.q ?? "").trim().slice(0, 90);
  const [t, results] = await Promise.all([
    getTranslations({ locale: safeLocale, namespace: "Search" }),
    q.length >= 2 ? searchPublicContent(safeLocale, q, 48) : Promise.resolve([] as PublicSearchItem[]),
  ]);

  return (
    <main dir={localeDirection(safeLocale)} className="min-h-screen bg-offwhite">
      <PageHero title={t("title")} />

      <div className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
        <form action={`/${safeLocale}/search`} method="get" role="search" className="flex gap-3">
          <input
            name="q"
            defaultValue={q}
            placeholder={t("placeholder")}
            aria-label={t("placeholder")}
            minLength={2}
            maxLength={90}
            required
            className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-white px-4 text-sm"
          />
          <button
            type="submit"
            className="h-12 shrink-0 rounded-xl bg-burgundy px-6 text-sm font-bold text-white hover:bg-burgundyDark"
          >
            {t("go")}
          </button>
        </form>

        {q.length < 2 ? (
          <p className="text-sm text-gray-600">{t("hint")}</p>
        ) : results.length === 0 ? (
          <p className="text-sm text-gray-600">{t("empty")}</p>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2">
            {results.map((item) => (
              <li key={item.id}>
                <Link
                  href={item.href}
                  className="flex h-full gap-4 rounded-2xl border border-line bg-white p-4 transition hover:shadow-md"
                >
                  <span className="relative h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-sand">
                    {item.image ? (
                      // eslint-disable-next-line @next/next/no-img-element -- catalogue images come from many hosts
                      <img src={item.image} alt="" loading="lazy" className="h-full w-full object-cover" />
                    ) : null}
                  </span>
                  <span className="min-w-0 space-y-1">
                    <small className="text-xs font-bold text-burgundy">
                      {item.type === "project" ? t("project") : t("article")}
                    </small>
                    <b className="block truncate text-base text-gray-900">{item.title}</b>
                    <span className="block text-sm leading-relaxed text-gray-600">
                      {item.summary.slice(0, 170)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
