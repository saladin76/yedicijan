import type { ReactElement } from "react";
import { getTranslations } from "next-intl/server";
import PageHero from "@/components/brand/PageHero";

/**
 * Shared layout for the static legal-style pages (accessibility statement, cookie policy,
 * donation policy). A sticky contents list beside a stack of icon-led sections, in the same
 * visual language as the privacy and terms pages. Copy comes from the `legal` namespace.
 */

/** Section glyphs (24x24 stroke icons). */
export const LEGAL_ICONS: Record<string, ReactElement> = {
  heart: <path d="M12 21s-7.5-4.7-7.5-10A4.5 4.5 0 0 1 12 8a4.5 4.5 0 0 1 7.5 3c0 5.3-7.5 10-7.5 10Z" />,
  file: (
    <>
      <path d="M6 4h9l5 5v11a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z" />
      <path d="M15 4v5h5" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 6h16M4 12h16M4 18h16" />
      <circle cx="9" cy="6" r="2" />
      <circle cx="15" cy="12" r="2" />
      <circle cx="8" cy="18" r="2" />
    </>
  ),
  accessibility: (
    <>
      <circle cx="12" cy="4.5" r="1.8" />
      <path d="M4.5 8.5c2.4.9 4.9 1.4 7.5 1.4s5.1-.5 7.5-1.4" />
      <path d="M12 9.9V15M12 15l-3 6M12 15l3 6" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </>
  ),
  receipt: (
    <>
      <path d="M7 3h10l2 2v16l-3-2-2 2-2-2-2 2-2-2-3 2V5l2-2Z" />
      <path d="M9 9h6M9 13h6" />
    </>
  ),
  wallet: (
    <>
      <rect x="3" y="7" width="18" height="12" rx="2" />
      <path d="M3 10h18M16 14h2" />
    </>
  ),
  route: (
    <>
      <circle cx="6" cy="19" r="2" />
      <circle cx="18" cy="5" r="2" />
      <path d="M18 7v6a4 4 0 0 1-4 4H8" />
    </>
  ),
  cookie: (
    <>
      <path d="M12 3a9 9 0 1 0 9 9 4 4 0 0 1-5-5 3.5 3.5 0 0 1-4-4Z" />
      <path d="M9 11h.01M13 15h.01M8.5 15.5h.01M14 10h.01" />
    </>
  ),
};

export type LegalIconName = keyof typeof LEGAL_ICONS;

export interface LegalSection {
  /** Anchor id, used by the contents list. */
  id: string;
  /** Key of the heading in the `legal` namespace. */
  headingKey: string;
  /** Key of the body copy in the `legal` namespace. */
  bodyKey: string;
  icon: LegalIconName;
}

export default async function LegalPage({
  locale,
  titleKey,
  sections,
}: {
  locale: string;
  titleKey: string;
  sections: readonly LegalSection[];
}) {
  const t = await getTranslations({ locale, namespace: "legal" });

  return (
    <main className="min-h-screen bg-offwhite">
      <PageHero title={t(titleKey)} />

      <div className="mx-auto my-10 grid max-w-5xl gap-10 px-4 sm:my-14 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start">
        <nav aria-label={t("tocLabel")} className="flex flex-col gap-1 lg:sticky lg:top-28">
          {sections.map((section) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              className="block border-s-2 border-transparent px-2.5 py-2 text-sm font-semibold text-gray-500 hover:border-burgundy hover:text-burgundy"
            >
              {t(section.headingKey)}
            </a>
          ))}
        </nav>

        <article className="space-y-8 rounded-[28px] border border-line bg-white px-5 py-10 sm:px-10">
          {sections.map((section) => (
            <section key={section.id} id={section.id} className="flex scroll-mt-32 items-start gap-4">
              <span
                aria-hidden="true"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sand text-burgundy"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="19"
                  height="19"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {LEGAL_ICONS[section.icon]}
                </svg>
              </span>
              <div className="min-w-0 space-y-2">
                <h2 className="text-lg font-bold text-gray-900">{t(section.headingKey)}</h2>
                <p className="text-sm leading-relaxed text-gray-600">{t(section.bodyKey)}</p>
              </div>
            </section>
          ))}
        </article>
      </div>
    </main>
  );
}
