/**
 * Rebuilding a declined donation into cart lines.
 *
 * Kept apart from the client helpers so it stays a plain function over data: the "try again"
 * button on the failure page depends on it, and it is the piece worth testing on its own.
 */
import type { NewCartLine } from "./client";

/** A declined donation, in the shape GET /api/donations/[id] returns it. */
export type DeclinedDonationLines = {
  currency?: string | null;
  items?: Array<{
    campaignId?: string | null; amount?: number | null; amountUSD?: number | null; shareCount?: number | null;
    campaign?: { title?: string | null; images?: string[] | null } | null;
  }> | null;
  categoryItems?: Array<{
    categoryId?: string | null; amount?: number | null; amountUSD?: number | null;
    category?: { name?: string | null; image?: string | null } | null;
  }> | null;
};

/**
 * The cart lines a declined donation should become. Projects first, then categories (a zakat
 * country is a category line). A line without a target or without a positive amount is dropped:
 * it could never be paid, and keeping it would only block the rest of the basket.
 */
export function declinedDonationLines(donation: DeclinedDonationLines): NewCartLine[] {
  const currency = donation.currency || "USD";
  const lines: NewCartLine[] = [];
  for (const it of donation.items ?? []) {
    const amount = Number(it?.amount);
    if (!it?.campaignId || !(amount > 0)) continue;
    lines.push({
      campaign: { id: it.campaignId, title: it.campaign?.title ?? "", image: it.campaign?.images?.[0] ?? null },
      amount,
      amountUSD: Number(it.amountUSD ?? amount),
      currency,
      ...(it.shareCount ? { shareCount: Number(it.shareCount) } : {}),
    });
  }
  for (const it of donation.categoryItems ?? []) {
    const amount = Number(it?.amount);
    if (!it?.categoryId || !(amount > 0)) continue;
    lines.push({
      category: { id: it.categoryId, name: it.category?.name ?? "", image: it.category?.image ?? null },
      amount,
      amountUSD: Number(it.amountUSD ?? amount),
      currency,
    });
  }
  return lines;
}
