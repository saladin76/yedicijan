import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { execFileSync } from "node:child_process";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

// Every destination here must be a page that still exists. The marketing overview, أداء الحملات
// and التوصيات pages, and the platform-connections overview, الحسابات الإعلانية, Webhooks and
// سجلات المنصات pages, were deleted — so the routes that used to land on them now land on the
// surviving page that covers the same ground (attribution/tracking for marketing, tracking/health
// for platform connections). The deleted routes themselves are redirected too, at the bottom.
const marketingRedirects = [
  ["/dashboard/marketing/ai-assistant", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing/campaign-links", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing/campaign-links/:id", "/dashboard/marketing/attribution?linkId=:id"],
  ["/dashboard/marketing/campaign-operating-center", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing/command-center", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing/connections", "/dashboard/platform-connections/tracking"],
  ["/dashboard/marketing/connections/catalog", "/dashboard/platform-connections/tracking"],
  ["/dashboard/marketing/connections/health", "/dashboard/platform-connections/health"],
  ["/dashboard/marketing/data-sync", "/dashboard/platform-connections/tracking"],
  ["/dashboard/marketing/google-ads", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing/insights", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing/quality", "/dashboard/marketing/tracking"],
  ["/dashboard/marketing/results", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing/sync-log", "/dashboard/platform-connections/health"],
  ["/dashboard/marketing/tracking-hub", "/dashboard/marketing/tracking"],
  ["/dashboard/marketing-intelligence", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/action-items", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/ads-recommendations", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/attribution-verification", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/audit", "/dashboard/marketing/tracking"],
  ["/dashboard/marketing-intelligence/budget-decisions", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/budget-recommendations", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/campaign-links", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/campaign-links/health", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/conversion-value-audit", "/dashboard/marketing/tracking"],
  ["/dashboard/marketing-intelligence/data", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/decisions", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/executive-overview", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/final-readiness", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/launch-readiness", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/meta-sync", "/dashboard/platform-connections/tracking"],
  ["/dashboard/marketing-intelligence/platform-metrics", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/platform-metrics/import", "/dashboard/platform-connections/tracking"],
  ["/dashboard/marketing-intelligence/platform-status", "/dashboard/platform-connections/health"],
  ["/dashboard/marketing-intelligence/platform-sync", "/dashboard/platform-connections/tracking"],
  ["/dashboard/marketing-intelligence/repair-center", "/dashboard/marketing/tracking"],
  ["/dashboard/marketing-intelligence/site-vs-platform", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/system-map", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/test-checklist", "/dashboard/marketing/tracking"],
  ["/dashboard/link-generator", "/dashboard/marketing/attribution#builder"],
  ["/dashboard/conversion-events", "/dashboard/marketing/tracking"],
  ["/dashboard/conversion-events/timeline", "/dashboard/marketing/tracking"],
  ["/dashboard/conversion-events/retry-truth", "/dashboard/marketing/tracking"],
  // Removed pages. Bookmarks and old deep links land on the nearest surviving page instead of 404.
  // The campaign detail screen is gone: a campaign now opens its channel report
  // directly. The channel is not in the URL, so this lands on the list, where the
  // row links through with the right channel.
  // The `(?!new$)` guard matters: redirects are evaluated before filesystem
  // routing, so a bare `:id` would also swallow `/campaigns/new` and make it
  // impossible to create a campaign.
  ["/dashboard/communication/campaigns/:id((?!new$)[^/]+)", "/dashboard/communication/campaigns"],
  ["/dashboard/messages", "/dashboard/inbox"],
  // Monthly (recurring) donations are gone; every donation is one-time now.
  ["/dashboard/monthly", "/dashboard/donations"],
  ["/dashboard/marketing", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing/performance", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing/recommendations", "/dashboard/marketing/attribution"],
  ["/dashboard/platform-connections", "/dashboard/platform-connections/tracking"],
  ["/dashboard/platform-connections/ad-accounts", "/dashboard/platform-connections/tracking"],
  ["/dashboard/platform-connections/webhooks", "/dashboard/platform-connections/communication"],
  ["/dashboard/platform-connections/logs", "/dashboard/platform-connections/health"],
] as const;

/** The deployed commit, embedded at build time for /api/admin/build-info (ported from Minber al-Aqsa). */
function buildSourceSha() {
  try { const sha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8", timeout: 1000, stdio: ["ignore", "pipe", "ignore"] }).trim(); return /^[a-f0-9]{40}$/.test(sha) ? sha : ""; }
  catch { return ""; }
}

/** Remote image origins, shared by next/image and the CSP img-src so the two cannot drift apart. */
const remoteImagePatterns: NonNullable<NonNullable<NextConfig["images"]>["remotePatterns"]> = [
  { protocol: "https", hostname: "res.cloudinary.com" },
  { protocol: "https", hostname: "i.ibb.co" },
  { protocol: "https", hostname: "yedicihan.org" },
  { protocol: "https", hostname: "picsum.photos" },
  { protocol: "https", hostname: "images.unsplash.com" },
  { protocol: "https", hostname: "via.placeholder.com" },
  { protocol: "https", hostname: "yedicihan.org" },
  { protocol: "https", hostname: "muslimglobalrelief.org" },
  { protocol: "https", hostname: "example.com" },
  { protocol: "https", hostname: "img.youtube.com" },
  { protocol: "https", hostname: "newarab.com" },
  { protocol: "https", hostname: "i0.wp.com" },
  { protocol: "https", hostname: "middleeastmonitor.com" },
  { protocol: "https", hostname: "division.iium.edu.my" },
];

/**
 * Security headers for every route. Origins are the ones the code actually loads:
 * GTM and gtag (components/DeferredGTM.tsx, components/TrackingPixels.tsx), Meta pixel
 * (connect.facebook.net, graph calls are server-side only), TikTok pixel (analytics.tiktok.com),
 * X/Twitter uwt.js (static.ads-twitter.com), Clarity (components/MicrosoftClarity.tsx),
 * Contentsquare (components/DeferredGTM.tsx), Google Fonts CSS (lib/templates/font.ts),
 * YouTube/Vimeo/Maps iframes, and the Cloudinary and other image hosts above.
 * The CSP ships as Report-Only: review the console/report output before switching to enforce.
 */
const TRACKER_SCRIPT_ORIGINS = [
  "https://www.googletagmanager.com",
  "https://www.google-analytics.com",
  "https://connect.facebook.net",
  "https://analytics.tiktok.com",
  "https://static.ads-twitter.com",
  "https://www.clarity.ms",
  "https://scripts.clarity.ms",
  "https://t.contentsquare.net",
];

function buildContentSecurityPolicy(isDev: boolean) {
  const imageHosts = [...new Set(remoteImagePatterns.map((p) => `https://${p.hostname}`))];
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // 'unsafe-inline' is needed by the inline GTM/Meta/TikTok bootstrap snippets; 'unsafe-eval' only in dev.
    "script-src": ["'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : []), ...TRACKER_SCRIPT_ORIGINS],
    "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
    "font-src": ["'self'", "data:", "https://fonts.gstatic.com"],
    "img-src": ["'self'", "data:", "blob:", ...imageHosts, "https://www.facebook.com", "https://www.google.com", "https://analytics.tiktok.com", "https://www.google-analytics.com", "https://www.googletagmanager.com", "https://static.ads-twitter.com"],
    "media-src": ["'self'", "blob:", "https://res.cloudinary.com"],
    "connect-src": ["'self'", "https://www.google-analytics.com", "https://region1.google-analytics.com", "https://analytics.google.com", "https://www.googletagmanager.com", "https://analytics.tiktok.com", "https://www.facebook.com", "https://connect.facebook.net", "https://analytics.twitter.com", "https://static.ads-twitter.com", "https://t.contentsquare.net", "https://www.clarity.ms", "https://c.clarity.ms", "https://k.clarity.ms"],
    "frame-src": ["'self'", "https://www.youtube.com", "https://www.youtube-nocookie.com", "https://player.vimeo.com", "https://www.google.com", "https://www.googletagmanager.com"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'self'"],
  };
  return Object.entries(directives).map(([name, values]) => `${name} ${[...new Set(values)].join(" ")}`).join("; ");
}

const securityHeaders = (isDev: boolean) => [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  // Global default. The inbox and conversation routes below override microphone for voice notes.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
  { key: "Content-Security-Policy-Report-Only", value: buildContentSecurityPolicy(isDev) },
];

const nextConfig: NextConfig = {
  env: { BUILD_SOURCE_SHA: buildSourceSha() },
  experimental: {
    optimizePackageImports: ["lucide-react", "framer-motion", "motion", "@radix-ui/react-icons", "date-fns", "react-use"],
    optimizeCss: true,
    // No `inlineCss`: it put the whole 245 KB stylesheet in every page twice (a <style> tag and
    // the RSC payload) — ~480 KB more HTML to parse per visit and nothing cached between pages.
  },
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 2592000,
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 64, 96, 128, 256, 384],
    remotePatterns: remoteImagePatterns,
  },
  typescript: { ignoreBuildErrors: true },
  devIndicators: { position: "bottom-right" },
  reactStrictMode: true,
  serverExternalPackages: ["@usewaypoint/email-builder"],
  compiler: { removeConsole: process.env.NODE_ENV === "production" ? { exclude: ["error", "warn"] } : false },
  // Minber al-Aqsa #261: voice notes need browser microphone permission on the WhatsApp conversation pages.
  // Yedicihan sends no site-wide Permissions-Policy, so these two rules only make the policy explicit there.
  async headers() {
    // Order matters: the global rule comes first so the route-specific Permissions-Policy below replaces it.
    return [
      { source: "/:path*", headers: securityHeaders(process.env.NODE_ENV !== "production") },
      {
        source: "/dashboard/communication/inbox/:path*",
        headers: [{ key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), browsing-topics=()" }],
      },
      {
        source: "/dashboard/communication/conversations/:path*",
        headers: [{ key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), browsing-topics=()" }],
      },
    ];
  },
  async redirects() {
    return [
      ...marketingRedirects.map(([source, destination]) => ({ source, destination, permanent: false })),
      { source: "/page/biz-kimiz", destination: "/tr/about-us", permanent: true },
      { source: "/page/saglik", destination: "/tr", permanent: true },
      { source: "/page/yardim", destination: "/tr/contact-us", permanent: true },
      { source: "/ar/donates", destination: "/ar/campaigns", permanent: true },
      { source: "/donates", destination: "/en/campaigns", permanent: true },
    ];
  },
};

module.exports = withNextIntl(nextConfig);
