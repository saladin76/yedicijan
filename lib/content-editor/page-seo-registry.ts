/**
 * The public pages whose search and sharing metadata the dashboard manages (Minber al-Aqsa's registry,
 * rebuilt for Yedicihan's own site). Minber's list names Minber's pages and its route map; this one lists
 * Yedicihan's public pages and their paths. Yedicihan's page titles come from its central SEO helper rather
 * than per-page message keys, so `titleKeys`/`descriptionKey` are empty and the editor starts from empty values.
 */
export const MANAGED_SEO_PAGES = [
  { key: "home", label: "الصفحة الرئيسية", path: "", namespace: "homepage", titleKeys: [], descriptionKey: "", seoTitle: "seo.title" },
  { key: "projects", label: "المشاريع", path: "campaigns", namespace: "", titleKeys: [], descriptionKey: "", seoTitle: "" },
  { key: "blog", label: "المدونة", path: "blog", namespace: "", titleKeys: [], descriptionKey: "", seoTitle: "" },
  { key: "about", label: "من نحن", path: "about-us", namespace: "", titleKeys: [], descriptionKey: "", seoTitle: "" },
  { key: "contact", label: "تواصل معنا", path: "contact-us", namespace: "", titleKeys: [], descriptionKey: "", seoTitle: "" },
  { key: "zakat", label: "الزكاة", path: "zakat", namespace: "", titleKeys: [], descriptionKey: "", seoTitle: "" },
  { key: "waqf", label: "الوقف", path: "waqf", namespace: "", titleKeys: [], descriptionKey: "", seoTitle: "" },
  { key: "privacy", label: "سياسة الخصوصية", path: "privacy", namespace: "", titleKeys: [], descriptionKey: "", seoTitle: "" },
  { key: "terms", label: "الشروط والأحكام", path: "terms", namespace: "", titleKeys: [], descriptionKey: "", seoTitle: "" },
] as const;

export function managedSeoPage(key: string) { return MANAGED_SEO_PAGES.find((page) => page.key === key); }

/** The page's path after `/{locale}` ("" for home). Yedicihan uses one slug for every locale. */
export function managedPagePath(key: string, locale: string) {
  void locale;
  const page = managedSeoPage(key);
  if (!page || !page.path) return "";
  return "/" + page.path;
}

export const PAGE_SEO_FIELDS = [
  ["metaTitle", "عنوان البحث"], ["metaDescription", "وصف البحث"], ["seoKeyword", "العبارة الرئيسية المستهدفة"],
  ["ogTitle", "عنوان المشاركة"], ["ogDescription", "وصف المشاركة"], ["ogImage", "صورة المشاركة"], ["imageAlt", "وصف الصورة"],
] as const;
export type PageSeoValues = Record<string, string>;
export type PageSeoLocales = Record<string, PageSeoValues>;
