import { sanitizeDonationAttribution } from "@/lib/attribution/sanitize";

/**
 * What GET /api/donations may put in a browser (ported from Minber al-Aqsa, cut to our schema).
 *
 * The list is served to the revenue dashboard and to a signed-in donor asking for their own
 * history. Neither needs the gateway's raw answer, the stored card payload, or the bank's
 * references: the admin dialog reads those from /api/admin/donations/[id]/gateway, which is
 * guarded on its own. `providerRaw` is still READ on the server — it is what `securityMode`
 * is derived from — and dropped here, at the response boundary, after that work is done.
 */
export const PRIVATE_DONATION_LIST_KEYS = [
  "providerRaw",
  "cardDetails",
  "providerAuthCode",
  "providerHostRefNum",
  "attribution",
  "conversionEventsSentAt",
  "conversionFailedEventsSentAt",
] as const;

/**
 * Staff with revenue access keep the source badge and the conversion timestamps the audit
 * dialog shows. The raw snapshot never goes out as stored: older records can carry keys we
 * no longer recognise, so it passes through the same allowlist the donation POST uses.
 * A donor session gets none of it.
 */
export function donationListSafeFields<T extends object>(
  donation: T,
  options: { revenueAuthorized?: boolean } = {},
): Omit<T, (typeof PRIVATE_DONATION_LIST_KEYS)[number]> {
  const safe: Record<string, unknown> = { ...(donation as Record<string, unknown>) };
  const attribution = safe.attribution;
  const conversionEventsSentAt = safe.conversionEventsSentAt;
  const conversionFailedEventsSentAt = safe.conversionFailedEventsSentAt;
  for (const key of PRIVATE_DONATION_LIST_KEYS) delete safe[key];
  if (options.revenueAuthorized) {
    safe.attribution = sanitizeDonationAttribution(attribution) ?? null;
    safe.conversionEventsSentAt = conversionEventsSentAt ?? null;
    safe.conversionFailedEventsSentAt = conversionFailedEventsSentAt ?? null;
  }
  return safe as Omit<T, (typeof PRIVATE_DONATION_LIST_KEYS)[number]>;
}
