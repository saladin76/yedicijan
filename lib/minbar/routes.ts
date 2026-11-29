/**
 * Minber al-Aqsa's route map, reduced to Yedicihan's own public routes. Ported dashboard code (major projects,
 * banners, the content editor) builds public links through `miaPath` / `slugFor`; Minber's slugs (`/bagislar`, its
 * own pages) are not ported. Every Yedicihan page uses one slug for every locale.
 */
export type MinbarRoute = "home" | "projects" | "projectDetail" | "category" | "blog" | "article" | "zakat" | "waqf" | "about" | "contact";

export const SLUGS: Record<MinbarRoute, string> = {
  home: "",
  projects: "campaigns",
  projectDetail: "campaign",
  category: "category",
  blog: "blog",
  article: "blog",
  zakat: "zakat",
  waqf: "waqf",
  about: "about-us",
  contact: "contact-us",
};

/** The route's slug for a locale (Yedicihan: the same for every locale). */
export function slugFor(route: MinbarRoute, locale: string): string {
  void locale;
  return SLUGS[route];
}

/** `/{locale}/{slug}/{...extra}` for one of Yedicihan's public routes. */
export function miaPath(route: MinbarRoute, locale: string, ...extra: string[]): string {
  const parts = [locale, SLUGS[route], ...extra].filter(Boolean);
  return "/" + parts.join("/");
}
