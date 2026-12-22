import { prisma } from "@/lib/prisma";
import { pickTranslation } from "@/lib/i18n/translation-fallback";
import {
  SETTINGS_CATEGORY_NAME,
  REGION_CATEGORY_PREFIX,
  REGION_ORDER,
  ITEM_GROUPS,
  itemKeyFromTitle,
  regionKeyFromCategoryName,
  type ItemGroup,
  type RegionKey,
} from "./constants";

export type RamadanItem = {
  id: string;
  label: string;
  priceUSD: number;
  group: ItemGroup;
};

export type RamadanRegion = {
  key: RegionKey;
  name: string;
  items: RamadanItem[];
};

export type RamadanData = {
  regions: RamadanRegion[];
};

/** Returns null when the page is off (no settings row, or isActive is false). */
export async function getRamadanData(locale: string): Promise<RamadanData | null> {
  const settings = await prisma.category.findUnique({
    where: { name: SETTINGS_CATEGORY_NAME },
    select: { isActive: true },
  });
  if (!settings?.isActive) return null;

  const regionCategories = await prisma.category.findMany({
    where: { name: { startsWith: REGION_CATEGORY_PREFIX, not: SETTINGS_CATEGORY_NAME } },
    select: {
      name: true,
      order: true,
      translations: { select: { locale: true, name: true } },
      campaigns: {
        where: { isActive: true, isDeleted: { not: true } },
        select: {
          id: true,
          title: true,
          sharePriceUSD: true,
          translations: { select: { locale: true, title: true } },
        },
      },
    },
    orderBy: { order: "asc" },
  });

  const regions: RamadanRegion[] = [];
  for (const cat of regionCategories) {
    const regionKey: RegionKey | null = regionKeyFromCategoryName(cat.name);
    if (!regionKey) continue;

    const regionTranslation = pickTranslation(cat.translations, locale);
    const regionName = regionTranslation?.name ?? cat.name.replace(REGION_CATEGORY_PREFIX, "");

    const items: RamadanItem[] = [];
    for (const camp of cat.campaigns) {
      const itemKey = itemKeyFromTitle(camp.title);
      if (!itemKey || camp.sharePriceUSD == null) continue;
      const campTranslation = pickTranslation(camp.translations, locale);
      const label = (campTranslation?.title ?? camp.title).replace(/ — .+$/, "");
      items.push({
        id: camp.id,
        label,
        priceUSD: camp.sharePriceUSD,
        group: ITEM_GROUPS[itemKey],
      });
    }

    if (items.length === 0) continue;
    regions.push({ key: regionKey, name: regionName, items });
  }
  regions.sort((a, b) => REGION_ORDER.indexOf(a.key) - REGION_ORDER.indexOf(b.key));

  return { regions };
}
