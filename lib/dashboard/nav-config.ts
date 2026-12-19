import type { DashboardPermissionKey } from "./permissions";
import type { NavIconName } from "./nav-icons";

export type DashboardNavItem = {
  key: DashboardPermissionKey;
  /** Shown when the user holds any of these keys (Minber al-Aqsa); defaults to [key]. */
  anyPermissions?: DashboardPermissionKey[];
  title: string;
  href: string;
  /** Rendered in the sidebar and the command palette. */
  icon: NavIconName;
  /** Extra search terms for the command palette — English slugs, synonyms, provider names. */
  keywords?: string[];
  /**
   * Opts this item into a live count pill in the sidebar.
   *
   * A slug, not a number: this module is plain serialisable data that server components import,
   * so it must not reach for a session, a database or a fetch. `DashboardLayoutClient` maps the
   * slug to a poller and hands the resolved numbers back down.
   */
  badge?: DashboardNavBadgeKey;
  /** Shown to admins only, whatever permissions a staff member holds. */
  adminOnly?: boolean;
};

/** Counters the sidebar knows how to fetch. */
export type DashboardNavBadgeKey = "inboxUnread" | "whatsappUnread";

export type DashboardNavGroup = { group: string; items: DashboardNavItem[] };

// Sidebar Information Architecture — practical, permission-gated sections in a fixed order.
// Provider setup and operational sync stay under "ربط المنصات والإرسال".
//
// Every item carries its OWN icon. Icons used to be looked up by `key` (the permission key)
// in DashboardLayoutClient, which meant the six "التواصل" items and the five operations items
// all shared one permission key and therefore rendered the identical MessageSquare glyph —
// the icon column conveyed nothing. Per-item icons fix that.
//
// Titles are also unique across the whole sidebar now. "نظرة عامة" and "السجلات المتقدمة"
// each appeared twice in different groups, and "الحملات" meant message campaigns here but
// fundraising projects two groups up; with a command palette searching these labels,
// ambiguous titles become unusable.
export const DASHBOARD_NAV_GROUPS: DashboardNavGroup[] = [
  {
    group: "الرئيسية",
    items: [
      { key: "revenue", title: "اللوحة الرئيسية", href: "/dashboard", icon: "layoutDashboard", keywords: ["home", "overview", "الرئيسية"] },
      { key: "bankTransfers", title: "التحويلات البنكية", href: "/dashboard/bank-transfers", icon: "landmark", keywords: ["bank", "transfers", "حوالات"] },
      // Minber al-Aqsa lists the referral pages in its sidebar; here they sit in the main group, because Yedicihan's
      // marketing group is pinned to its two approved pages (tests/integration-settings/marketing-structure).
      { key: "referrals", title: "صفحات جمع التبرعات والإحالات", href: "/dashboard/referrals", icon: "heartHandshake", keywords: ["fundraisers", "referral pages", "إحالات", "جمع التبرعات"] },
      { key: "donors", title: "المتبرعون", href: "/dashboard/users/donors", icon: "users", keywords: ["donors", "users", "متبرعين"] },
    ],
  },
  {
    group: "الحملات والمحتوى",
    items: [
      { key: "campaigns", title: "المشاريع", href: "/dashboard/campaigns", icon: "heart", keywords: ["projects", "campaigns", "مشاريع"] },
      { key: "categories", title: "الحملات والدول", href: "/dashboard/categories", icon: "globe", keywords: ["categories", "countries", "تصنيفات"] },
      { key: "blog", title: "المدونة", href: "/dashboard/blog", icon: "penLine", keywords: ["blog", "posts", "مقالات"] },
      // Built, API-backed, and previously unreachable. Slides and ticker both control what the
      // PUBLIC site renders, so leaving them unlinked meant no one could edit live UI.
      { key: "slides", title: "الشرائح", href: "/dashboard/slides", icon: "images", keywords: ["slides", "slider", "hero"] },
      { key: "siteContent", title: "ترتيب الصفحة الرئيسية", href: "/dashboard/homepage-layout", icon: "layoutTemplate", keywords: ["homepage", "home", "layout", "order", "sections", "arrange", "الرئيسية", "ترتيب", "أقسام", "أولوية", "priority"] },
      { key: "ticker", title: "شريط التبرعات", href: "/dashboard/ticker", icon: "ticket", keywords: ["ticker", "marquee"] },
      // Minber al-Aqsa content pages (port 2; dashboard side only — Yedicihan's public pages do not read them yet).
      { key: "siteContent", title: "المشاريع الكبرى", href: "/dashboard/super-categories", icon: "layers", keywords: ["super", "category", "programme", "landing", "أقسام", "برنامج"] },
      { key: "siteContent", title: "الأسئلة الشائعة", href: "/dashboard/faqs", icon: "helpCircle", keywords: ["faq", "أسئلة", "questions", "help"] },
      { key: "siteContent", title: "البانرات", href: "/dashboard/urgent-banners", icon: "alertTriangle", keywords: ["urgent", "banner", "banners", "emergency", "طوارئ", "بانر", "عاجل"] },
      { key: "siteContent", title: "الفيديوهات", href: "/dashboard/videos", icon: "video", keywords: ["videos", "فيديو"] },
      { key: "siteContent", title: "برامجنا المصورة", href: "/dashboard/playlists", icon: "listVideo", keywords: ["playlists", "programs", "series", "برامج", "سلاسل", "youtube"] },
      { key: "siteContent", title: "التقارير", href: "/dashboard/reports", icon: "fileText", keywords: ["reports", "تقارير", "pdf", "annual"] },
      { key: "siteContent", anyPermissions: ["siteContent", "blog", "campaigns", "categories"], title: "مركز SEO والترجمات", href: "/dashboard/seo-pages", icon: "globe", keywords: ["seo", "editorial", "translation", "metadata", "ترجمة", "فهرسة", "بحث"] },
      { key: "campaigns", title: "إعدادات السلة", href: "/dashboard/cart-settings", icon: "shoppingCart", keywords: ["cart", "basket", "السلة", "team", "support", "upsell"] },
      { key: "siteContent", title: "التبرع السريع", href: "/dashboard/quick-donation", icon: "heartHandshake", keywords: ["quick", "donation", "amounts", "سريع", "مبالغ"] },
      // Minber al-Aqsa port 3: thank-you certificates and receipts (no waqf certificate).
      { key: "siteContent", title: "الشهادات", href: "/dashboard/certificates", icon: "award", keywords: ["certificate", "certificates", "receipt", "thanks", "شهادة", "شهادات", "إهداء", "إيصال", "شكر"] },
      { key: "waqf", title: "الصناديق الوقفية", href: "/dashboard/waqf", icon: "infinity", keywords: ["waqf", "funds", "وقف", "صناديق"] },
    ],
  },
  {
    group: "التواصل",
    items: [
      // The six "مركز التواصل" entries that lived here pointed into /dashboard/operations, which
      // has been removed along with the whole التشغيل section. What remains below is the part of
      // التواصل that is not operations: the template/trigger editor and the send log.
      // Previously unreachable (no nav entry, no inbound link) despite being fully built with
      // working APIs. Titled "قوالب البريد والمحفّزات" rather than "القوالب" to distinguish it
      // from the communication-campaign templates directly above — it is a different page that
      // owns the email/WhatsApp templates AND the message triggers, including the
      // DONATION_LAPSED reminder.
      // Per-channel pages: each answers "what did we send on this channel, and what happened to
      // it afterwards" — the delivery/open/click detail the flat send log cannot show.
      { key: "messages", title: "الحملات التسويقية", href: "/dashboard/communication/campaigns", icon: "megaphone", keywords: ["campaigns", "marketing", "حملات", "تسويق", "broadcast", "bulk"] },
      { key: "messages", title: "البريد الإلكتروني", href: "/dashboard/communication/email", icon: "mail", keywords: ["email", "بريد", "elastic"] },
      { key: "messages", title: "واتساب", href: "/dashboard/communication/whatsapp", icon: "messageCircle", keywords: ["whatsapp", "واتساب", "meta"] },
      // WhatsApp conversations (Minber al-Aqsa #256): a new section; the contact-form inbox (/dashboard/inbox) stays separate.
      { key: "messages", title: "محادثات واتساب", href: "/dashboard/communication/conversations", icon: "messageCircle", keywords: ["conversations", "whatsapp inbox", "chat", "replies", "محادثات", "واتساب", "ردود", "دردشة"], badge: "whatsappUnread" },
      { key: "messages", title: "الرسائل النصية", href: "/dashboard/communication/sms", icon: "messageSquare", keywords: ["sms", "نصية", "netgsm", "brevo"] },
      { key: "templates", title: "قوالب البريد والمحفّزات", href: "/dashboard/templates", icon: "mail", keywords: ["email", "triggers", "محفزات"] },
      // Was the second tab of /dashboard/messages, behind a page that defaults to the outbound
      // log — so visitor mail had no sidebar entry and no command-palette hit. It is inbound
      // human correspondence, not send telemetry, and belongs beside the channels, not inside them.
      { key: "badges", title: "الشارات", href: "/dashboard/badges", icon: "award", keywords: ["badges"] },
      // The flat outbound send log (/dashboard/messages) is gone. Per-channel delivery detail lives
      // in البريد الإلكتروني / واتساب / الرسائل النصية above.
      { key: "messages", title: "الرسائل الواردة", href: "/dashboard/inbox", icon: "inbox", keywords: ["inbox", "inbound", "contact", "واردة", "زوار", "تواصل"], badge: "inboxUnread" },
    ],
  },
  {
    group: "التسويق",
    items: [
      // The overview, أداء الحملات and التوصيات pages were removed; what is left is the part of
      // التسويق that owns real, first-party data: our own links and our own tracking.
      { key: "referrals", title: "الروابط والإسناد", href: "/dashboard/marketing/attribution", icon: "link", keywords: ["attribution", "referrals", "links", "utm"] },
      { key: "pixels", title: "التتبع والتحويلات", href: "/dashboard/marketing/tracking", icon: "target", keywords: ["tracking", "pixels", "conversions", "capi"] },
    ],
  },
  {
    group: "ربط المنصات والإرسال",
    items: [
      // The overview, الحسابات الإعلانية, Webhooks and سجلات المنصات pages were removed. The three
      // pages left are the ones that configure something: pixels, providers, and the health check.
      { key: "platformConnections", title: "بكسلات التتبع", href: "/dashboard/platform-connections/tracking", icon: "radar", keywords: ["pixels", "meta", "tiktok", "snap"] },
      { key: "platformConnections", title: "مزودو التواصل والإرسال", href: "/dashboard/platform-connections/communication", icon: "server", keywords: ["providers", "twilio", "smtp", "whatsapp"] },
      { key: "platformConnections", title: "تحليلات Google Analytics", href: "/dashboard/google-analytics", icon: "barChart", keywords: ["google analytics", "ga4", "visitors", "traffic", "تحليلات", "زوار"] },
      { key: "platformConnections", title: "إدارة Google Search", href: "/dashboard/marketing/google-search", icon: "target", keywords: ["google ads", "search", "keywords", "جوجل", "كلمات"] },
      { key: "platformConnections", title: "فحص الاتصال", href: "/dashboard/platform-connections/health", icon: "heartPulse", keywords: ["health", "status", "diagnostics"] },
      // Holds the bot token, so it needs the same grant as managing provider credentials;
      // the page rule in permissions.ts and this entry use the same key.
      { key: "platformConnectionsAdmin", title: "تيليجرام", href: "/dashboard/telegram", icon: "send", keywords: ["telegram", "bot", "notifications"] },
    ],
  },
  {
    group: "الإدارة",
    items: [
      { key: "slides", title: "معرض لقطات من الميدان", href: "/dashboard/gallery", icon: "images", adminOnly: true, keywords: ["gallery", "photos", "images", "field", "email", "معرض", "صور", "لقطات"] },
      { key: "team", title: "الفريق", href: "/dashboard/users/team", icon: "userCog", keywords: ["team", "staff", "permissions", "صلاحيات"] },
      { key: "generalSettings", title: "تجديدات الخدمات", href: "/dashboard/renewals", icon: "repeat", adminOnly: true, keywords: ["renewal", "subscription", "billing", "expiry", "تجديد", "اشتراك", "دفع"] },
      { key: "generalSettings", title: "الإعدادات", href: "/dashboard/general/payment-gateways", icon: "settings", keywords: ["settings", "payment", "gateways"] },
      { key: "logs", title: "الأمان وحالة الموقع", href: "/dashboard/security", icon: "shield", adminOnly: true, keywords: ["security", "emergency", "maintenance", "pause", "ip", "country", "block", "أمان", "طوارئ", "إيقاف", "حظر"] },
      { key: "logs", title: "سجلات النظام", href: "/dashboard/logs", icon: "scrollText", keywords: ["logs", "audit", "system"] },
    ],
  },
];

/**
 * Pages that exist and are permission-guarded but are deliberately not in the
 * sidebar (as in Minber al-Aqsa). They are only used as a last-resort landing page, so a staffer
 * whose sole grant is one of these keys lands somewhere real instead of being
 * bounced out of the dashboard. `ads` → the ads analytics page.
 */
export const DASHBOARD_UNLISTED_LANDINGS: { href: string; key: DashboardPermissionKey }[] = [
  { href: "/dashboard/ads", key: "ads" },
];

export const DASHBOARD_NAV_HREFS_ORDERED: string[] = [
  ...DASHBOARD_NAV_GROUPS.flatMap((g) => g.items.map((i) => i.href)),
  ...DASHBOARD_UNLISTED_LANDINGS.map((l) => l.href),
];

export function dashboardHrefToPermissionKey(
  href: string,
): DashboardPermissionKey | null {
  for (const g of DASHBOARD_NAV_GROUPS) {
    const found = g.items.find((i) => i.href === href);
    if (found) return found.key;
  }
  return DASHBOARD_UNLISTED_LANDINGS.find((l) => l.href === href)?.key ?? null;
}

export function resolveActiveDashboardHref(pathname: string, hrefs: readonly string[]): string | null {
  return [...hrefs]
    .filter((href) => pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`)))
    .sort((a, b) => b.length - a.length)[0] ?? null;
}

export const DASHBOARD_PERMISSION_ROWS: {
  key: DashboardPermissionKey;
  group: string;
  title: string;
}[] = [
  { key: "revenue", group: "الرئيسية", title: "اللوحة الرئيسية" },
  { key: "bankTransfers", group: "الرئيسية", title: "التحويلات البنكية" },
  { key: "donors", group: "الرئيسية", title: "المتبرعون" },
  { key: "campaigns", group: "الحملات والمحتوى", title: "المشاريع" },
  { key: "categories", group: "الحملات والمحتوى", title: "الحملات والدول" },
  { key: "blog", group: "الحملات والمحتوى", title: "المدونة" },
  // P3-2: these five keys were valid in DASHBOARD_PERMISSION_KEYS and enforced by the API
  // guards, but appeared in NO grant UI — so they could never actually be granted, and a user
  // holding one saw an empty sidebar and got bounced out of the dashboard. Now that their
  // pages are linked in the nav above, they must also be grantable.
  { key: "slides", group: "الحملات والمحتوى", title: "الشرائح" },
  { key: "ticker", group: "الحملات والمحتوى", title: "شريط التبرعات" },
  { key: "waqf", group: "الحملات والمحتوى", title: "الصناديق الوقفية" },
  { key: "siteContent", group: "الحملات والمحتوى", title: "محتوى الموقع" },
  // Group was "التشغيل / التواصل"; التشغيل no longer exists, so these two are plain التواصل.
  { key: "templates", group: "التواصل", title: "قوالب البريد والمحفّزات" },
  // The outbound send log page is gone; `messages` now grants the inbox and the per-channel
  // communication pages, which all check the same key.
  { key: "badges", group: "التواصل", title: "الشارات" },
  { key: "messages", group: "التواصل", title: "الرسائل الواردة والتواصل" },
  // No sidebar item carries `ads` any more — the marketing overview, performance and
  // recommendations pages were removed. The key stays grantable because the route guard still
  // maps the /dashboard/marketing prefix to it, so revoking it here would silently strand any
  // staffer whose only grant is `ads`.
  { key: "ads", group: "التسويق", title: "عرض صفحات التسويق" },
  { key: "referrals", group: "التسويق", title: "إدارة الروابط والإسناد" },
  { key: "pixels", group: "التسويق", title: "عرض التتبع والتحويلات" },
  { key: "platformConnections", group: "ربط المنصات والإرسال", title: "ربط المنصات والإرسال" },
  { key: "team", group: "الإدارة", title: "الفريق" },
  { key: "generalSettings", group: "الإدارة", title: "الإعدادات" },
  { key: "logs", group: "الإدارة", title: "السجلات المتقدمة" },
];

export const ACTION_PERMISSION_ROWS: {
  key: DashboardPermissionKey;
  title: string;
  description: string;
}[] = [
  {
    key: "reportsExport",
    title: "تصدير التقارير",
    description: "إظهار زر تصدير التقارير والسماح بتنزيل ملفات التقارير من لوحة التحكم.",
  },
  {
    key: "donationsEdit",
    title: "تعديل وإدارة التبرعات",
    description: "السماح بإدارة بيانات التبرعات من الجداول مع تحديث إجماليات المشاريع والحملات تلقائيًا.",
  },
];
