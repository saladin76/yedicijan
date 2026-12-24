/**
 * Repairs the link between the Ramadan region categories and their package campaigns.
 *
 * Campaign ↔ Category is a MongoDB many-to-many: Prisma keeps BOTH scalar arrays,
 * Campaign.categoryIds and Category.campaignIds, and reads category.campaigns from the
 * latter. The seed set categoryIds directly instead of using `connect`, so the category
 * side stayed empty and the public page found no items — it kept showing "قريبًا" even
 * with the switch on.
 *
 * Reads first and prints what it finds; writes only the categories that are missing a
 * link, through `connect` so Prisma maintains both sides. Safe to run again.
 */
import { PrismaClient } from "@prisma/client";
import { SETTINGS_CATEGORY_NAME, REGION_CATEGORY_PREFIX } from "../lib/ramadan/constants";

const prisma = new PrismaClient();

async function main() {
  const regions = await prisma.category.findMany({
    where: { name: { startsWith: REGION_CATEGORY_PREFIX, not: SETTINGS_CATEGORY_NAME } },
    select: { id: true, name: true, campaignIds: true },
    orderBy: { order: "asc" },
  });
  if (regions.length === 0) {
    console.log("⛔ no Ramadan region categories found — run the seed first");
    return;
  }

  let repaired = 0;
  for (const region of regions) {
    const owned = await prisma.campaign.findMany({
      where: { categoryIds: { has: region.id } },
      select: { id: true },
    });
    const linked = new Set(region.campaignIds);
    const missing = owned.filter((c) => !linked.has(c.id));
    console.log(
      `${region.name}: ${owned.length} حملة تشير للتصنيف · ${region.campaignIds.length} مربوطة من جهة التصنيف` +
        (missing.length ? ` → ناقص ${missing.length}` : " ✅"),
    );
    if (missing.length === 0) continue;
    await prisma.category.update({
      where: { id: region.id },
      data: { campaigns: { connect: missing.map((c) => ({ id: c.id })) } },
    });
    repaired += missing.length;
  }

  console.log(repaired ? `\n🔧 تم ربط ${repaired} حملة.` : "\n✅ لا شيء للإصلاح.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
