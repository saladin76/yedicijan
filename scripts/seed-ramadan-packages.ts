// Run with:  npx tsx scripts/seed-ramadan-packages.ts
//
// One-off, idempotent seed for the "باقات رمضان" feature. Creates, if missing:
//  - one settings Category ("رمضان — إعدادات الصفحة") whose isActive flag is the
//    page's master on/off switch (edited from the dashboard), and whose
//    navigationVisible is false so it never shows up in any public category list;
//  - 8 region Categories (also navigationVisible:false — they're not meant to be
//    browsed on their own, only pulled together by the Ramadan page);
//  - one Campaign per (region, item) pair that already has a confirmed price,
//    with fundraisingMode "SHARES" and a per-locale shareLabels unit name.
//
// No new Prisma models/fields — everything here uses the existing Category /
// Campaign tables, per the approved architecture. Items still missing a
// confirmed water-delivery price (see PENDING below) are skipped entirely:
// nothing fake is created for them, and the public page shows its own
// "price not yet confirmed" notice for those slots.
//
// Safe to re-run: every create is guarded by a "does this already exist" check
// keyed on a stable name, so re-running after partial failure won't duplicate
// rows or clobber any price an admin has since edited by hand.

import { PrismaClient } from "@prisma/client";
import { generateUniqueSlug, generateUniqueLocaleSlug } from "../lib/slug";
import { CAMPAIGN_TRANSLATION_LOCALES } from "../lib/campaign/admin-create-core";
import {
  SETTINGS_CATEGORY_NAME,
  REGION_NAMES_AR,
  REGION_NAMES_I18N,
  ITEM_LABELS_AR,
  ITEM_LABELS_I18N,
  REGION_ORDER,
  ITEM_ORDER,
  type ItemKey,
  type RegionKey,
} from "../lib/ramadan/constants";

const prisma = new PrismaClient();

// region -> item -> confirmed USD price. A key absent from this map (or set to
// null) has no confirmed price yet and is skipped — see PENDING below.
const PRICES: Record<RegionKey, Partial<Record<ItemKey, number>>> = {
  gaza: { quran: 260, mushaf: 5, meal: 7, sofra: 28, zakat: 10, eid: 50, basket: 60, jerry: 1, tank: 250 },
  jerusalem: { quran: 600, mushaf: 15, meal: 8, sofra: 32, zakat: 10, eid: 50, basket: 60, jerry: 1 /* tank: not yet confirmed */ },
  syria: { quran: 250, mushaf: 5, meal: 3, sofra: 12, zakat: 10, eid: 50, basket: 40, jerry: 0.25, tank: 120 },
  sudan: { quran: 180, mushaf: 5, meal: 3, sofra: 12, zakat: 10, eid: 40, basket: 45, jerry: 0.25, tank: 100 },
  yemen: { quran: 185, mushaf: 5, meal: 3, sofra: 12, zakat: 10, eid: 20, basket: 35 /* jerry: not yet confirmed */, tank: 100 },
  turkey: { quran: 340, mushaf: 5, meal: 8, sofra: 32, zakat: 10, eid: 35, basket: 30, jerry: 0.25 /* tank: not yet confirmed */ },
  rohingya: { quran: 300, mushaf: 5, meal: 3, sofra: 12, zakat: 10, eid: 35, basket: 30 /* jerry: not yet confirmed */, tank: 100 },
  africa: { quran: 160, mushaf: 5, meal: 2.5, sofra: 10, zakat: 10, eid: 20, basket: 20, jerry: 0.2 /* tank: not yet confirmed */ },
};

const PENDING: Array<{ region: RegionKey; item: ItemKey }> = [
  { region: "jerusalem", item: "tank" },
  { region: "yemen", item: "jerry" },
  { region: "turkey", item: "tank" },
  { region: "rohingya", item: "jerry" },
  { region: "africa", item: "tank" },
];

function shareLabelsFor(itemKey: ItemKey): Record<string, { singular: string; plural: string }> {
  const out: Record<string, { singular: string; plural: string }> = {
    ar: { singular: ITEM_LABELS_AR[itemKey], plural: ITEM_LABELS_AR[itemKey] },
  };
  for (const locale of CAMPAIGN_TRANSLATION_LOCALES) {
    const label = ITEM_LABELS_I18N[itemKey][locale] ?? ITEM_LABELS_I18N[itemKey].en;
    out[locale] = { singular: label, plural: label };
  }
  return out;
}

async function ensureSettingsCategory() {
  const existing = await prisma.category.findUnique({ where: { name: SETTINGS_CATEGORY_NAME } });
  if (existing) {
    console.log(`ℹ️  settings category already exists (isActive=${existing.isActive})`);
    return existing;
  }
  const slug = await generateUniqueSlug(prisma.category, SETTINGS_CATEGORY_NAME, {
    fallbackPrefix: "ramadan-settings",
  });
  const created = await prisma.category.create({
    data: {
      name: SETTINGS_CATEGORY_NAME,
      description: "سجل داخلي: isActive هنا هو مفتاح تشغيل/إيقاف صفحة باقات رمضان العامة. لا يُعرض في أي قائمة عامة.",
      slug,
      isActive: false, // off until an admin turns it on from the dashboard
      navigationVisible: false,
      order: 999,
    },
  });
  console.log(`✅ created settings category (${created.id}), isActive=false — turn it on from the dashboard when ready`);
  return created;
}

async function ensureRegionCategory(region: RegionKey) {
  const name = `رمضان — ${REGION_NAMES_AR[region]}`;
  const existing = await prisma.category.findUnique({ where: { name } });
  if (existing) {
    console.log(`ℹ️  region category skipped — already exists: "${name}"`);
    return existing;
  }
  const slug = await generateUniqueSlug(prisma.category, name, { fallbackPrefix: `ramadan-${region}` });
  const created = await prisma.category.create({
    data: {
      name,
      description: `باقة رمضان — ${REGION_NAMES_AR[region]}`,
      slug,
      isActive: true,
      navigationVisible: false,
      order: REGION_ORDER.indexOf(region),
    },
  });

  const translationRows = [];
  for (const locale of CAMPAIGN_TRANSLATION_LOCALES) {
    const name_i18n = `Ramadan — ${REGION_NAMES_I18N[region][locale] ?? REGION_NAMES_I18N[region].en}`;
    const tSlug = await generateUniqueLocaleSlug(prisma.categoryTranslation, name_i18n, {
      locale,
      fallbackPrefix: `ramadan-${region}`,
    });
    translationRows.push({
      categoryId: created.id,
      locale,
      name: name_i18n,
      slug: tSlug,
    });
  }
  await prisma.categoryTranslation.createMany({ data: translationRows });

  console.log(`✅ created region category "${name}" (${created.id}) with ${translationRows.length} translations`);
  return created;
}

async function ensureItemCampaign(region: RegionKey, item: ItemKey, categoryId: string, priceUSD: number) {
  const title = `${ITEM_LABELS_AR[item]} — ${REGION_NAMES_AR[region]}`;
  // title isn't a unique field on Campaign, so dedupe with findFirst instead of findUnique
  const existing = await prisma.campaign.findFirst({ where: { title } });
  if (existing) {
    console.log(`ℹ️  campaign skipped — already exists: "${title}"`);
    return;
  }

  const slug = await generateUniqueSlug(prisma.campaign, title, { fallbackPrefix: `ramadan-${region}-${item}` });
  const description = `${ITEM_LABELS_AR[item]} ضمن باقات رمضان لمنطقة ${REGION_NAMES_AR[region]}. دفعة لمرة واحدة.`;

  const created = await prisma.campaign.create({
    data: {
      title,
      description,
      slug,
      targetAmount: priceUSD,
      currentAmount: 0,
      images: [],
      isActive: true,
      goalType: "OPEN",
      fundraisingMode: "SHARES",
      sharePriceUSD: priceUSD,
      shareLabels: shareLabelsFor(item),
      // `connect`, not a raw categoryIds array. Campaign ↔ Category is a MongoDB
      // many-to-many: Prisma keeps BOTH scalar arrays and reads category.campaigns
      // from Category.campaignIds. Writing categoryIds alone leaves the category
      // side empty, so the public page finds no items and shows "قريبًا" with the
      // switch on — which is exactly what the first seed did. The app's own
      // campaign creation (lib/campaign/admin-create.ts) connects for this reason.
      categories: { connect: { id: categoryId } },
    },
  });

  const translationRows = [];
  for (const locale of CAMPAIGN_TRANSLATION_LOCALES) {
    const itemLabel = ITEM_LABELS_I18N[item][locale] ?? ITEM_LABELS_I18N[item].en;
    const regionLabel = REGION_NAMES_I18N[region][locale] ?? REGION_NAMES_I18N[region].en;
    const titleI18n = `${itemLabel} — ${regionLabel}`;
    const descriptionI18n = `${itemLabel} as part of the Ramadan packages for ${regionLabel}. One-time payment.`;
    const tSlug = await generateUniqueLocaleSlug(prisma.campaignTranslation, titleI18n, {
      locale,
      fallbackPrefix: `ramadan-${region}-${item}`,
    });
    translationRows.push({
      campaignId: created.id,
      locale,
      title: titleI18n,
      description: descriptionI18n,
      slug: tSlug,
    });
  }
  await prisma.campaignTranslation.createMany({ data: translationRows });

  console.log(`  ✅ campaign "${title}" — $${priceUSD} (${created.id}), ${translationRows.length} translations`);
}

async function main() {
  console.log("🌙 Seeding باقات رمضان…\n");

  await ensureSettingsCategory();

  for (const region of REGION_ORDER) {
    const category = await ensureRegionCategory(region);
    for (const item of ITEM_ORDER) {
      const price = PRICES[region][item];
      if (price == null) {
        console.log(`  ⏭️  ${region}/${item} — no confirmed price yet, skipped`);
        continue;
      }
      await ensureItemCampaign(region, item, category.id, price);
    }
  }

  if (PENDING.length) {
    console.log(`\n⚠️  ${PENDING.length} items still need a confirmed price before they can be seeded:`);
    for (const p of PENDING) console.log(`   - ${REGION_NAMES_AR[p.region]} / ${ITEM_LABELS_AR[p.item]}`);
  }

  console.log("\n🌙 Done. The page stays off (settings category isActive=false) until an admin turns it on.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
