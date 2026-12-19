"use client";
/**
 * Adding to the cart from anywhere (project cards, waqf funds, zakat countries): guests keep
 * the line in the browser, signed-in donors on the server. Fires the events the navbar and the
 * floating cart button listen to, so the cart icon lights up without reloading the page.
 */
import axios from "axios";
import { useCart } from "@/hooks/useCart";
import type { CartLineView } from "./line";
import { declinedDonationLines, type DeclinedDonationLines } from "./restore";

export type { DeclinedDonationLines };

export const CART_CHANGED_EVENT = "cart-reminder:changed";
export const CART_ADDED_EVENT = "cart:added";

export type NewCartLine = {
  campaign?: { id: string; title: string; image?: string | null };
  category?: { id: string; name: string; image?: string | null };
  amount: number;
  amountUSD: number;
  currency: string;
  shareCount?: number;
  label?: string;
};

export async function addLineToCart(line: NewCartLine, signedIn: boolean): Promise<CartLineView> {
  let saved: CartLineView;
  if (signedIn) {
    const res = await axios.post("/api/cart", {
      ...(line.campaign ? { campaignId: line.campaign.id } : { categoryId: line.category!.id }),
      amount: line.amount,
      amountUSD: line.amountUSD,
      currency: line.currency,
      ...(line.shareCount ? { shareCount: line.shareCount } : {}),
      ...(line.label ? { label: line.label } : {}),
    });
    saved = res.data;
  } else {
    saved = {
      id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
      amount: line.amount,
      amountUSD: line.amountUSD,
      currency: line.currency,
      shareCount: line.shareCount ?? null,
      label: line.label ?? null,
      ...(line.campaign
        ? { campaignId: line.campaign.id, campaign: { id: line.campaign.id, title: line.campaign.title, images: line.campaign.image ? [line.campaign.image] : [] } }
        : { categoryId: line.category!.id, category: { id: line.category!.id, name: line.category!.name, image: line.category!.image ?? null } }),
    };
    useCart.getState().addItem(saved);
  }
  window.dispatchEvent(new CustomEvent(CART_CHANGED_EVENT));
  window.dispatchEvent(new CustomEvent(CART_ADDED_EVENT));
  return saved;
}

/**
 * Empty the cart once a donation is confirmed paid (PAID with a `paidAt` from the bank).
 * Nothing empties it earlier: a donor who is declined must find their choice where they left it.
 * The server rows matter most — leaving them is how a donor ends up paying the same basket twice.
 */
export async function clearCartAfterPayment(signedIn: boolean): Promise<void> {
  useCart.getState().clearItems();
  if (signedIn) {
    // Leaving rows behind is a nuisance; breaking the success page is not acceptable.
    await axios.delete("/api/cart").catch(() => undefined);
  }
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(CART_CHANGED_EVENT));
}

export async function restoreCartLines(donation: DeclinedDonationLines, signedIn: boolean): Promise<number> {
  const lines = declinedDonationLines(donation);
  /* The basket is never emptied before the bank, so a donor who checked out from the cart still
     has those lines sitting there. Adding them again would put the same project in the cart
     twice and invite paying for it twice. A line already there is counted, not re-added.
     A cart we cannot read throws: a missed restore is recoverable, a doubled basket is not. */
  const already = await cartTargetIds(signedIn);
  let present = 0;
  for (const line of lines) {
    const target = line.campaign?.id ?? line.category?.id;
    if (target && already.has(target)) { present += 1; continue; }
    // One line that closed since the attempt must not cost the donor the rest of the basket.
    try { await addLineToCart(line, signedIn); present += 1; } catch { /* skip that line */ }
  }
  return present;
}

/** What the cart already holds, by project or category id. */
async function cartTargetIds(signedIn: boolean): Promise<Set<string>> {
  const rows: Array<Record<string, unknown>> = signedIn
    ? (await axios.get("/api/cart")).data
    : (useCart.getState().items as Array<Record<string, unknown>>);
  const ids = new Set<string>();
  for (const row of rows ?? []) {
    const target = row?.campaignId ?? row?.categoryId;
    if (typeof target === "string" && target) ids.add(target);
  }
  return ids;
}
