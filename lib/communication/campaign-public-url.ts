/**
 * Ported from Minber al-Aqsa, adapted to Yedicihan's site: its host and its own donation pages
 * (`/{locale}/campaigns`, `/{locale}/campaign/{id}`, `/{locale}/category/{id}`, and Yedicihan's
 * own zakat and waqf pages). Minber's route map is not ported.
 */
const SITE = "https://www.yedicihan.org";
const HOSTS = ["yedicihan.org", "www.yedicihan.org"];
const DONATION_PATH = /^\/(?:[a-z]{2}\/)?(?:campaigns|campaign|category|zakat|waqf)(?:\/|$)/i;

export function publicDonationUrl(value: string): URL | null {
  try {
    const url = new URL(value, SITE);
    if (url.protocol !== "https:" || !HOSTS.includes(url.hostname) || url.username || url.password) return null;
    // Receipts, sign-in, private documents and payment callback URLs carry access credentials.
    if (/\/(?:api|dashboard|auth|login|receipt|certificates?|success|failure)(?:\/|$)/i.test(url.pathname)) return null;
    if ([...url.searchParams.keys()].some(key => /^(?:t|token|accessToken|signature|orderId|donationId)$/i.test(key))) return null;
    if (!DONATION_PATH.test(decodeURIComponent(url.pathname))) return null;
    return url;
  } catch { return null; }
}
