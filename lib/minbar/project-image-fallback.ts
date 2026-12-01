/**
 * Public image selection for the dashboard SEO previews (ported from Minber al-Aqsa, reduced to what the
 * ported pages use). Minber's retired-Cloudinary filter and its logo placeholder are its own data, so
 * Yedicihan falls back to its own logo.
 */
export const PUBLIC_CAMPAIGN_IMAGE_PLACEHOLDER = "/yedicijan_logo.png";

export function publicCampaignImages(
  sources: readonly (string | null | undefined)[] | null | undefined,
): string[] {
  return [...new Set((sources ?? [])
    .filter((url): url is string => typeof url === "string" && !!url.trim())
    .map((url) => url.trim()))];
}

export function publicCampaignImage(
  sources: readonly (string | null | undefined)[] | null | undefined,
): string {
  return publicCampaignImages(sources)[0] ?? PUBLIC_CAMPAIGN_IMAGE_PLACEHOLDER;
}
