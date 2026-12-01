import { prisma } from "@/lib/prisma";

/** "a,b" → ["a","b"]; "all" or empty → null. */
function idList(raw: string | null | undefined): string[] | null {
  const ids = [...new Set(String(raw ?? "").split(",").map((v) => v.trim()).filter((v) => v && v !== "all"))];
  return ids.length ? ids : null;
}

export type DonationRelationFilterInput = {
  campaignId?: string | null;
  categoryId?: string | null;
};

export type DonationRelationFilterIds = {
  /** null means no project filter; [] means the selected project has no donations. */
  campaignDonationIds: string[] | null;
  /** null means no category filter; [] means the selected category has no donations. */
  categoryDonationIds: string[] | null;
  /** null means no category filter; [] means the category has no campaigns. */
  categoryCampaignIds: string[] | null;
};

/**
 * Resolve dashboard filters through the scalar foreign-key columns. The
 * donation table can then be queried by its own indexed ObjectId field instead
 * of asking Prisma/Mongo to traverse multiple relation collections per row.
 */
export async function resolveDonationRelationFilterIds({
  campaignId,
  categoryId,
}: DonationRelationFilterInput): Promise<DonationRelationFilterIds> {
  const selectedCampaignId = idList(campaignId);
  const selectedCategoryId = idList(categoryId);

  const [campaignItems, categoryCampaigns, categoryItems] = await Promise.all([
    selectedCampaignId
      ? prisma.donationItem.findMany({
          where: { campaignId: { in: selectedCampaignId } },
          select: { donationId: true },
        })
      : Promise.resolve(null),
    selectedCategoryId
      ? prisma.campaign.findMany({
          where: { categoryIds: { hasSome: selectedCategoryId } },
          select: { id: true },
        })
      : Promise.resolve(null),
    selectedCategoryId
      ? prisma.donationCategoryItem.findMany({
          where: { categoryId: { in: selectedCategoryId } },
          select: { donationId: true },
        })
      : Promise.resolve(null),
  ]);

  const categoryCampaignIds = categoryCampaigns?.map(({ id }) => id) ?? null;
  const categoryCampaignItems = categoryCampaignIds?.length
    ? await prisma.donationItem.findMany({
        where: { campaignId: { in: categoryCampaignIds } },
        select: { donationId: true },
      })
    : selectedCategoryId
      ? []
      : null;

  const categoryDonationIds = selectedCategoryId
    ? [
        ...new Set([
          ...(categoryCampaignItems ?? []).map(({ donationId }) => donationId),
          ...(categoryItems ?? []).map(({ donationId }) => donationId),
        ]),
      ]
    : null;

  return {
    campaignDonationIds:
      campaignItems == null
        ? null
        : [...new Set(campaignItems.map(({ donationId }) => donationId))],
    categoryDonationIds,
    categoryCampaignIds,
  };
}

// Minber's resolveSubscriptionRelationFilterIds (recurring plans) is not ported: Yedicihan has no recurring donations.
