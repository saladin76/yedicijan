/**
 * Decides whether a donation may be hard-deleted.
 *
 * A donation with `paidAt` set has been settled: it is counted in campaign and
 * category totals, so deleting it would silently revert those totals. Settled
 * donations must be edited instead. Unsettled donations (never confirmed as
 * paid) never contributed to totals and remain deletable.
 */
export type DonationDeleteDecision =
  | { allowed: true }
  | { allowed: false; httpStatus: 409; code: "DONATION_SETTLED"; message: string };

export const DONATION_SETTLED_MESSAGE =
  "Paid donations cannot be deleted. Edit it instead.";

export function donationDeleteDecision(donation: {
  paidAt: Date | string | null | undefined;
}): DonationDeleteDecision {
  if (donation.paidAt != null) {
    return {
      allowed: false,
      httpStatus: 409,
      code: "DONATION_SETTLED",
      message: DONATION_SETTLED_MESSAGE,
    };
  }
  return { allowed: true };
}
