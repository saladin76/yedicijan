import "server-only";
import { prisma } from "@/lib/prisma";
import { CATEGORY_ACTIVE_OR_UNSET } from "@/lib/campaign/soft-delete-filter";
import { pickTranslation, translationLocaleWhere } from "@/lib/i18n/translation-fallback";
import { applyProjectFilterOrder, type ProjectFilterOption } from "./project-filter-options";
import type { PrismaClient } from "@prisma/client";

/**
 * The one ordered list of project filters (categories and published major projects), saved in
 * GlobalSettings.projectFilterOrder. Ported from Minber al-Aqsa without its catalogue navigation:
 * Minber's fixed destinations (Gaza, al-Aqsa, al-Quds, waqf/zakat/restoration/recurring pages) do not
 * exist in Yedicihan, so the registry holds only Yedicihan's own categories and major projects.
 */
export async function readProjectFilterRegistry(locale: string, database: Pick<PrismaClient, "category" | "superCategory" | "globalSettings"> = prisma) {
  const [categories, programmes, settings] = await Promise.all([
    database.category.findMany({ where: CATEGORY_ACTIVE_OR_UNSET, select: { id: true, name: true, slug: true, previousSlugs: true, icon: true, order: true, translations: { where: translationLocaleWhere(locale), select: { locale: true, name: true, slug: true } } } }),
    database.superCategory.findMany({ where: { isActive: true }, select: { id: true, title: true, slug: true, previousSlugs: true, order: true, translations: { where: translationLocaleWhere(locale), select: { locale: true, title: true, slug: true } } } }),
    database.globalSettings.findFirst({ orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, updatedAt: true, projectFilterOrder: true } }),
  ]);
  const rows: ProjectFilterOption[] = [
    ...categories.map(row => { const translation = pickTranslation(row.translations, locale); return { key: `category:${row.id}`, id: row.id, kind: "category" as const, name: translation?.name || row.name, slug: translation?.slug || row.slug || row.id, baseSlug: row.slug, previousSlugs: row.previousSlugs, icon: row.icon || "layout-grid", order: row.order, projectIds: [] }; }),
    ...programmes.map(row => { const translation = pickTranslation(row.translations, locale); return { key: `programme:${row.id}`, id: row.id, kind: "programme" as const, name: translation?.title || row.title, slug: translation?.slug || row.slug, baseSlug: row.slug, previousSlugs: row.previousSlugs, icon: "landmark", order: row.order, projectIds: [] }; }),
  ];
  return { items: applyProjectFilterOrder(rows, settings?.projectFilterOrder), settings };
}
