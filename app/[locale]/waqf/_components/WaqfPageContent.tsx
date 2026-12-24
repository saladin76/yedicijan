"use client";

/**
 * /waqf — waqf shares page, in the same language as the approved zakat page.
 *
 * Compact hero → navy "give a waqf" band: type (general first, designated second) →
 * general: optional field + amount | designated: project + share count → one gold button.
 * Then the open waqf projects (each card preselects itself in the band), the Bir Rumah
 * story with a well photo, the rules, the trust band and the FAQ.
 * Payment goes through the existing donation dialog, unchanged: category mode for a
 * general waqf, campaign mode for a designated one.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import axios from "axios";
import { useLocale, useTranslations } from "next-intl";
import {
  BadgeCheck, Baby, Building2, Check, Droplet, GraduationCap, Heart, House, Infinity as InfinityIcon, Landmark, Link2, Lock, Minus, Plus,
  ScrollText, ShieldCheck, ShoppingCart, Sparkles, Sun, X, type LucideIcon,
} from "lucide-react";
import { Link } from "@/i18n/routing";
import SectionHeading from "@/components/brand/SectionHeading";
import InlineBold from "@/components/InlineBold";
import MosqueIcon from "@/app/[locale]/_components/homepage/MosqueIcon";
import { useCurrency } from "@/context/CurrencyContext";
import { WAQF_SHARE_TRY } from "@/lib/waqf/config";
import { getCurrency, getCurrencySymbol } from "@/hooks/useCampaignValue";
import { useSession } from "next-auth/react";
import { toast } from "react-hot-toast";
import { addLineToCart, type NewCartLine } from "@/lib/cart/client";
import { CART_OPEN_EVENT } from "@/components/CartReminder";
import { formatNumber } from "@/hooks/formatNumber";
import { isolateLtr } from "@/lib/campaign/funding";
import { stripBoldMarkers } from "@/lib/text/inline-bold";
import { WAQF_MIN_SHARE_USD, waqfPathForLocale, type WaqfFundDTO, type WaqfSettingsDTO } from "@/lib/waqf/config";
import { MAX_SHARES, clampShares, parseWaqfLink, type WaqfLine } from "@/lib/waqf/link";

const DonationDialog = dynamic(() => import("@/components/DonationDialog"), { ssr: false });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Campaign = any;
type Category = { id: string; name: string; image?: string | null };
type Mode = "general" | "pick";

/** Every waqf is given in shares; a general-waqf share is $50, the smallest share on the page. */
const GENERAL_SHARE_USD = WAQF_MIN_SHARE_USD;
/** Solar power projects (homes, schools), in any site language. */
const ENERGY = /طاقة|شمسي|solar|g[üu]ne[şs]|solaire|surya/i;

/**
 * General waqf is given through funds: shares of $50 in a fund, which goes to the fund's open
 * projects. Each fund pools the site's projects of its kind (title or slug, any site language).
 */
const FUNDS: { key: string; Icon: LucideIcon | typeof MosqueIcon; match: RegExp; not?: RegExp; image: string }[] = [
  { key: "water", Icon: Droplet, match: /بئر|آبار|well|kuyu|sumur|puits|brunnen|pozo|poço/i, image: "/images/zakat-waqf/wq-well.jpg" },
  { key: "mosques", Icon: MosqueIcon, match: /مسجد|مساجد|بيوت الله|mosque|cami|mosqu[ée]e|moschee|mezquita|masjid|mesquita/i, image: "/images/zakat-waqf/wq-mosque.jpg" },
  { key: "education", Icon: GraduationCap, match: /مدرس|مدارس|school|okul|[ée]cole|schule|escuela|sekolah|escola/i, not: ENERGY, image: "/images/zakat-waqf/wq-mosque.jpg" },
  { key: "housing", Icon: House, match: /منزل|منازل|مساكن|سكني|house|home|konut|evler|maison|logement|haus|häuser|vivienda|casa|rumah|moradia/i, not: ENERGY, image: "/images/zakat-waqf/wq-mosque.jpg" },
  { key: "energy", Icon: Sun, match: ENERGY, image: "/images/zakat-waqf/wq-well.jpg" },
  { key: "orphans", Icon: Baby, match: /أيتام|ايتام|يتيم|orphan|yetim|orphelin|waise|hu[ée]rfano|yatim|[óo]rf[ãa]o/i, image: "/images/zakat-waqf/wq-well.jpg" },
];
/** A fund as the page shows it: a dashboard fund, or one of the built-in ones. */
type Fund = {
  key: string;
  /** "water", "mosques", … or "general"; links may name a built-in fund by it. */
  kind: string;
  Icon: LucideIcon | typeof MosqueIcon;
  project: Campaign | null;
  image: string;
  name: string;
  description: string;
  badge: string;
  shareUSD: number;
  progress: number | null;
};
/** One choice in "your waqf": a fund (f:<key>) or a project (p:<id>), with its number of shares. */
type Line = WaqfLine;

/** True while the element with this id is on screen — drives the mobile bar. */
function useInView(id: string) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = document.getElementById(id);
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { rootMargin: "-10% 0px -25% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [id]);
  return on;
}

/** A category the team marked as waqf, by slug or name, in any site language. */
const WAQF_CATEGORY = /waqf|wakaf|vak[ıi]f|وقف|أوقاف/i;

/** A site project of a kind the waqf funds hold (wells, mosques, schools, homes, solar power, orphans). */
const isWaqfProject = (c: Campaign) => FUNDS.some((f) => inFund(f, c));
function inFund(f: (typeof FUNDS)[number], c: Campaign) {
  const text = `${c?.title ?? ""} ${c?.slug ?? ""}`;
  return f.match.test(text) && !(f.not && f.not.test(text));
}

/** Fund kinds with default texts in the site's messages. */
const FUND_TEXT_KINDS = new Set(["water", "mosques", "education", "housing", "energy", "orphans"]);

/** A well, for the Bir Rumah story — matched on the project's title or slug in any site language. */
const WELL = /بئر|آبار|well|kuyu|sumur|puits|brunnen|pozo|poço/i;

export default function WaqfPageContent() {
  const t = useTranslations("Waqf");
  const tZ = useTranslations("Zakat");
  const tB = useTranslations("Brand");
  const locale = useLocale();
  const { convertToCurrency } = useCurrency();
  const symbol = getCurrencySymbol();
  const conv = (usd: number) => convertToCurrency(usd)?.convertedValue ?? usd;
  const money = (v: number) => isolateLtr(`${symbol}${formatNumber(Math.round(v))}`);

  const [category, setCategory] = useState<Category | null>(null);
  const [projects, setProjects] = useState<Campaign[]>([]);
  const [allCampaigns, setAllCampaigns] = useState<Campaign[]>([]);
  const [config, setConfig] = useState<{ settings: WaqfSettingsDTO; funds: WaqfFundDTO[] } | null>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      // One round of parallel requests: categories, the page's funds and settings (set from the
      // dashboard), and the site's projects.
      const [allCats, waqf, camps] = await Promise.all([
        axios.get(`/api/categories`, { params: { locale } }).then((r) => r.data).catch(() => null),
        axios.get(`/api/waqf`).then((r) => r.data).catch(() => null),
        axios.get(`/api/campaigns`, { params: { locale, limit: 100 } }).then((r) => r.data?.items ?? []).catch(() => []),
      ]);
      const list: { id: string; slug?: string; name?: string; image?: string | null }[] = allCats?.items ?? allCats ?? [];
      // The waqf category: slug "waqf", or any category the team named as waqf.
      const cat = list.find((c) => c.slug === "waqf") ?? list.find((c) => WAQF_CATEGORY.test(`${c.slug ?? ""} ${c.name ?? ""}`)) ?? null;
      const catItems: Campaign[] = cat?.slug
        ? (await axios.get(`/api/categories/${encodeURIComponent(cat.slug)}/campaigns`, { params: { locale, limit: 24 } }).catch(() => null))?.data?.items ?? []
        : [];
      if (!alive) return;
      if (cat?.id) setCategory({ id: cat.id, name: cat.name ?? "", image: cat.image });
      // Designated waqf: the waqf category's projects, or until it exists the site's projects of the funds' kinds.
      setProjects(cat?.id ? catItems : camps.filter(isWaqfProject));
      setAllCampaigns([...catItems, ...camps.filter((c: Campaign) => !catItems.some((x) => x.id === c.id))]);
      if (waqf?.settings) setConfig({ settings: waqf.settings, funds: Array.isArray(waqf.funds) ? waqf.funds : [] });
      setLoaded(true);
    })();
    return () => {
      alive = false;
    };
  }, [locale]);
  const settings = config?.settings;
  const pageShareUSD = Math.max(GENERAL_SHARE_USD, settings?.shareUSD ?? GENERAL_SHARE_USD);
  // Turkish lira is pinned, not converted: one waqf share costs ₺3,000 whatever the day's rate.
  // Only the page's standard share is pinned — a fund or project priced differently keeps the live
  // conversion, so a price of its own is never replaced by this one.
  const unitPrice = (usd: number) =>
    getCurrency() === "TRY" && usd === pageShareUSD ? WAQF_SHARE_TRY : conv(usd);
  const lineTotal = (usd: number, qty: number) => Math.round(unitPrice(usd) * qty * 100) / 100;
  const showDesignated = settings?.showDesignated !== false;

  const isShares = (c: Campaign) => c?.fundraisingMode === "SHARES" && Number(c?.sharePriceUSD) > 0;
  /** Every waqf project is given in shares: its own share price, never below $50. */
  const shareUSD = (c: Campaign) => (isShares(c) ? Math.max(GENERAL_SHARE_USD, Number(c.sharePriceUSD)) : GENERAL_SHARE_USD);
  const stats = (p: Campaign) => {
    const raised = conv(p.currentAmount ?? 0);
    const goal = conv(p.targetAmount ?? 0);
    const pct = goal > 0 ? Math.min(100, Math.round((raised / goal) * 100)) : 0;
    const left = p.targetAmount > 0 ? Math.max(0, Math.ceil(((p.targetAmount ?? 0) - (p.currentAmount ?? 0)) / shareUSD(p))) : null;
    return { raised, goal, pct, left };
  };

  // ── Band state ──
  const [modePick, setMode] = useState<Mode>("general");
  const mode: Mode = showDesignated ? modePick : "general";
  // A fund's money goes to its open project with the most left to raise, or to the waqf
  // category once the team creates one. The general fund needs that category.
  const funds = useMemo(() => {
    const need = (p: Campaign) => (p.targetAmount > 0 ? p.targetAmount - (p.currentAmount ?? 0) : Number.MAX_SAFE_INTEGER);
    const pick = (pool: Campaign[]) => [...pool].sort((a, b) => need(b) - need(a))[0] ?? null;
    const progressOf = (pool: Campaign[]) => {
      const goal = pool.reduce((n, p) => n + (p.targetAmount > 0 ? p.targetAmount : 0), 0);
      const raised = pool.reduce((n, p) => n + (p.targetAmount > 0 ? Math.min(p.currentAmount ?? 0, p.targetAmount) : 0), 0);
      return goal > 0 ? Math.min(100, Math.round((raised / goal) * 100)) : null;
    };
    // Funds saved from the dashboard win; without any, the six built-in ones.
    if (config?.funds.length) {
      const pickText = (f: WaqfFundDTO, k: "name" | "description" | "badge") => {
        const own = f.texts[locale as keyof WaqfFundDTO["texts"]]?.[k];
        if (own) return own;
        if (k === "badge") return "";
        if (f.kind !== "general" && FUND_TEXT_KINDS.has(f.kind)) return t(k === "name" ? `fund_${f.kind}` : `fund_${f.kind}_d`);
        return f.texts.en?.[k] || f.texts.ar?.[k] || "";
      };
      const out: Fund[] = [];
      for (const f of config.funds) {
        const builtIn = FUNDS.find((x) => x.key === f.kind);
        const pool = f.campaignIds.length
          ? allCampaigns.filter((c) => f.campaignIds.includes(c.id))
          : builtIn ? allCampaigns.filter((c) => inFund(builtIn, c)) : [];
        const project = pick(pool);
        if (!project && !category) continue;
        out.push({
          key: f.id,
          kind: f.kind,
          Icon: builtIn?.Icon ?? InfinityIcon,
          project,
          image: f.image ?? project?.images?.[0] ?? builtIn?.image ?? category?.image ?? "/images/zakat-waqf/wq-well.jpg",
          name: pickText(f, "name"),
          description: pickText(f, "description"),
          badge: f.featured ? pickText(f, "badge") : "",
          shareUSD: Math.max(GENERAL_SHARE_USD, f.shareUSD ?? pageShareUSD),
          progress: f.showProgress ? progressOf(pool) : null,
        });
      }
      return out;
    }
    const list: Fund[] = FUNDS.map((f) => {
      const project = pick(projects.filter((p) => inFund(f, p)));
      return { key: f.key, kind: f.key, Icon: f.Icon, project, image: project?.images?.[0] ?? f.image, name: t(`fund_${f.key}`), description: t(`fund_${f.key}_d`), badge: "", shareUSD: pageShareUSD, progress: null };
    }).filter((f) => f.project || category);
    if (category) list.push({ key: "general", kind: "general", Icon: InfinityIcon, project: null, image: category.image ?? "/images/zakat-waqf/wq-well.jpg", name: t("fund_general"), description: t("fund_general_d"), badge: "", shareUSD: pageShareUSD, progress: null });
    return list;
  }, [projects, allCampaigns, category, config, locale, pageShareUSD, t]);
  // ── Your waqf: several funds and projects at once, each with its own number of shares ──
  // Each card adds or removes itself; the shares (and the amount) add up across the cards.
  const [lines, setLines] = useState<Line[]>([]);
  const items = useMemo(
    () =>
      lines.flatMap((l) => {
        if (l.key.startsWith("f:")) {
          const f = funds.find((x) => x.key === l.key.slice(2));
          return f ? [{ key: l.key, qty: l.qty, fund: f, project: null as Campaign | null, name: f.name, image: f.image as string | null, unitUSD: f.shareUSD }] : [];
        }
        const p = projects.find((x) => x.id === l.key.slice(2));
        return p ? [{ key: l.key, qty: l.qty, fund: null as Fund | null, project: p, name: stripBoldMarkers(p.title), image: (p.images?.[0] ?? null) as string | null, unitUSD: shareUSD(p) }] : [];
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lines, funds, projects],
  );
  type Item = (typeof items)[number];
  const qtyOf = (key: string) => lines.find((l) => l.key === key)?.qty ?? 0;
  const toggleLine = (key: string) =>
    setLines((cur) => (cur.some((l) => l.key === key) ? cur.filter((l) => l.key !== key) : [...cur, { key, qty: 1 }]));
  const setLineQty = (key: string, n: number) => setLines((cur) => cur.map((l) => (l.key === key ? { ...l, qty: clampShares(n) } : l)));
  const removeLine = (key: string) => setLines((cur) => cur.filter((l) => l.key !== key));

  // A link can open a tab and preselect funds or projects:
  //   ?type=general|designated  &fund=water,mosques (key or kind)  &project=<id or slug>  &shares=3 (one choice)
  // Without one, the first fund is chosen, as before.
  const inited = useRef(false);
  useEffect(() => {
    if (!loaded || inited.current) return;
    inited.current = true;
    const { mode: linkMode, lines: linkLines } = parseWaqfLink(window.location.search, funds, projects, showDesignated);
    if (linkMode === "pick") setMode("pick");
    setLines(linkLines);
  }, [loaded, funds, projects, showDesignated]);

  /** Tab change keeps "your waqf" and writes the tab in the address, so the link can be shared. */
  const switchMode = (m: Mode) => {
    setMode(m);
    const u = new URL(window.location.href);
    u.searchParams.set("type", m === "pick" ? "designated" : "general");
    ["fund", "project", "shares"].forEach((k) => u.searchParams.delete(k));
    window.history.replaceState(window.history.state, "", u.toString());
  };
  const linkFor = (params: Record<string, string>) => {
    const u = new URL(`/${locale}${waqfPathForLocale(locale)}`, window.location.origin);
    for (const [k, val] of Object.entries(params)) u.searchParams.set(k, val);
    u.hash = "give";
    return u.toString();
  };
  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t("linkCopied"));
    } catch {
      window.prompt(t("copyLink"), url);
    }
  };

  const totalShares = items.reduce((n, it) => n + it.qty, 0);
  // Summed from the displayed line totals, so the pinned lira price is what the donor adds up.
  const total = items.reduce((n, it) => n + lineTotal(it.unitUSD, it.qty), 0);
  const single: Item | null = items.length === 1 ? items[0] : null;
  const canGive = items.length > 0;
  // One choice: the donation dialog as before. What it is opened for: a project (designated, or
  // a fund's project), else the waqf category.
  const giveCampaign = single ? single.project ?? single.fund?.project ?? null : null;
  const giveCategory = single?.fund && !single.fund.project ? category : null;
  const sharesText = (n: number) => t("shares", { count: n });
  // Saved with the donation so the team sees which fund (or designated waqf) and how many shares.
  const waqfNote = single ? `${t("eyebrow")} — ${single.fund ? single.fund.name : t("mode_pick")} · ${sharesText(single.qty)}` : "";

  // Several choices go to the cart as one line each and are paid in one checkout.
  const { data: session } = useSession();
  const [adding, setAdding] = useState(false);
  const cartLine = (it: Item): NewCartLine | null => {
    const amount = lineTotal(it.unitUSD, it.qty);
    // With a pinned lira price the dollar figure can no longer be the share's own USD price: the
    // donation is worth what was actually charged, converted back at the rate of the day.
    const pinned = getCurrency() === "TRY" && it.unitUSD === pageShareUSD;
    const perUSD = conv(1) || 1;
    const amountUSD = pinned
      ? Math.round((amount / perUSD) * 100) / 100
      : Math.round(it.unitUSD * it.qty * 100) / 100;
    const base = { amount, amountUSD, currency: getCurrency() };
    if (it.fund) {
      const label = `${it.fund.name} — ${sharesText(it.qty)}`;
      if (it.fund.project) return { ...base, campaign: { id: it.fund.project.id, title: stripBoldMarkers(it.fund.project.title), image: it.fund.project.images?.[0] }, shareCount: it.qty, label };
      if (category) return { ...base, category: { id: category.id, name: category.name, image: it.fund.image }, label };
      return null;
    }
    const pr = it.project!;
    return { ...base, campaign: { id: pr.id, title: stripBoldMarkers(pr.title), image: pr.images?.[0] }, shareCount: it.qty, label: `${t("mode_pick")} — ${sharesText(it.qty)}` };
  };
  /** Adds every choice to the cart; the ones added leave "your waqf", so a retry never adds twice. */
  const addAllToCart = async () => {
    if (!items.length || adding) return false;
    setAdding(true);
    const done: string[] = [];
    try {
      for (const it of items) {
        const line = cartLine(it);
        if (!line) continue;
        await addLineToCart(line, Boolean(session?.user));
        done.push(it.key);
      }
      if (done.length) toast.success(t("addedToCart"));
      return done.length > 0;
    } catch {
      toast.error(t("addToCartFailed"));
      return false;
    } finally {
      if (done.length) setLines((cur) => cur.filter((l) => !done.includes(l.key)));
      setAdding(false);
    }
  };
  const give = async () => {
    if (!canGive) return;
    if (single) {
      setOpen(true);
      return;
    }
    if (await addAllToCart()) window.dispatchEvent(new CustomEvent(CART_OPEN_EVENT));
  };
  const [open, setOpen] = useState(false);
  const inGive = useInView("give");
  const barShown = inGive && canGive && !open;
  // The phone bar lifts the floating cart and WhatsApp buttons above it (globals.css).
  useEffect(() => {
    document.documentElement.classList.toggle("has-mobile-donate-bar", barShown);
    return () => document.documentElement.classList.remove("has-mobile-donate-bar");
  }, [barShown]);
  const word = (n: number) => t("shares", { count: n });

  /** − n + under a chosen card: its own number of shares, adding to the total. */
  const cardStepper = (key: string, qty: number) => (
    <div className="flex items-center justify-between gap-2 border-t border-burgundy/15 bg-burgundy/[0.05] px-2.5 py-2">
      <button type="button" aria-label={t("less")} disabled={qty <= 1} onClick={() => setLineQty(key, qty - 1)} className="grid h-9 w-9 place-items-center rounded-xl bg-white text-deep shadow-sm ring-1 ring-line disabled:opacity-40"><Minus className="h-4 w-4" /></button>
      <span className="text-center leading-tight"><b className="block text-lg font-black tabular-nums text-deep">{qty}</b><span className="block text-[10.5px] font-bold text-gray-500">{t("sharesWord", { count: qty })}</span></span>
      <button type="button" aria-label={t("more")} disabled={qty >= MAX_SHARES} onClick={() => setLineQty(key, qty + 1)} className="grid h-9 w-9 place-items-center rounded-xl bg-gold text-deep shadow-sm disabled:opacity-40"><Plus className="h-4 w-4" /></button>
    </div>
  );

  const minShareUSD = pageShareUSD;
  const wellProject = projects.find((p) => WELL.test(`${p.title ?? ""} ${p.slug ?? ""}`) && p.images?.[0]);
  // The hero shows another project, so the well photo stays for the Bir Rumah story.
  const heroImage = settings?.heroImage ?? projects.find((p) => p !== wellProject && p.images?.[0])?.images?.[0] ?? category?.image ?? "/images/zakat-waqf/wq-mosque.jpg";
  const storyImage = settings?.storyImage ?? wellProject?.images?.[0] ?? "/images/zakat-waqf/wq-well.jpg";

  return (
    <main className="min-h-screen bg-offwhite">
      {/* ── Hero: compact, light wash ── */}
      <section className="relative isolate overflow-hidden bg-deep text-white">
        {/* eslint-disable-next-line @next/next/no-img-element -- admin uploads can live on any host */}
        {heroImage && <img src={heroImage} alt="" aria-hidden fetchPriority="high" className="absolute inset-0 -z-20 h-full w-full object-cover" />}
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-deep/85 via-deep/40 to-deep/0 rtl:bg-gradient-to-l" aria-hidden />
        <div className="absolute inset-0 -z-10 bg-deep/45 lg:hidden" aria-hidden />
        <div className="absolute inset-x-0 bottom-0 -z-10 h-32 bg-gradient-to-t from-deep/60 to-transparent" aria-hidden />
        <div className="mx-auto max-w-7xl px-5 pb-24 pt-6 sm:pb-28 sm:pt-10 lg:px-6 lg:pb-32">
          <nav aria-label="Breadcrumb" className="mb-5 text-[13px] font-semibold text-ice/80">
            <ol className="flex flex-wrap items-center gap-2">
              <li><Link href="/" className="hover:text-white">{tB("home")}</Link></li>
              <li className="text-white/40">/</li>
              <li className="text-white">{t("crumb")}</li>
            </ol>
          </nav>
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[1fr_auto]">
            <div className="max-w-2xl">
              <SectionHeading as="h1" tone="dark" eyebrow={t("eyebrow")} title={t("title")} mark={t("titleMark")} subtitle={t("subtitle")} />
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <a href="#give" className="inline-flex h-12 items-center gap-2 rounded-full bg-burgundy px-6 font-extrabold text-white shadow-[0_14px_30px_-14px_rgba(166,36,60,.8)] transition-colors hover:bg-burgundyDark"><Heart className="h-4 w-4" />{t("panelCta")}</a>
                <a href="#rules" className="inline-flex h-12 items-center gap-2 rounded-full border-[1.5px] border-white/40 bg-deep/20 px-5 font-bold text-white backdrop-blur-sm transition-colors hover:bg-white/10"><ScrollText className="h-4 w-4 text-gold" />{t("ctaRules")}</a>
              </div>
              <ul className="mt-5 flex flex-wrap gap-2 text-[12.5px] font-bold text-white/90">
                <li className="inline-flex items-center gap-1.5 rounded-full bg-deep/30 px-3 py-1.5 ring-1 ring-white/15 backdrop-blur-sm"><BadgeCheck className="h-4 w-4 text-gold" />{tZ("chipSince")}</li>
                <li className="inline-flex items-center gap-1.5 rounded-full bg-deep/30 px-3 py-1.5 ring-1 ring-white/15 backdrop-blur-sm"><Landmark className="h-4 w-4 text-gold" />{tZ("chipSupervised")}</li>
              </ul>
            </div>
            {(
              <div className="hidden items-center gap-4 rounded-[24px] bg-white/95 p-4 pe-6 text-deep shadow-[0_24px_50px_-24px_rgba(0,0,0,.5)] lg:flex">
                <span className="grid h-16 w-16 place-items-center rounded-2xl bg-gold text-deep"><InfinityIcon className="h-8 w-8" /></span>
                <span>
                  <span className="block text-xs font-bold text-gray-500">{t("heroFrom")}</span>
                  <b className="block text-3xl font-black leading-tight">{money(unitPrice(minShareUSD))}</b>
                  {projects.length > 0 && <span className="text-xs font-bold text-burgundy">{t("heroOpen", { count: projects.length })}</span>}
                </span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ── Give: type toggle + fund / project cards (several at once) beside a sticky "your waqf" panel ── */}
      <section id="give" className="relative z-10 -mt-16 scroll-mt-28 pb-14 sm:pb-20">
        <div className="mx-auto grid max-w-7xl items-start gap-6 px-4 sm:px-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-8 lg:px-6">
          <div className="rounded-[28px] border border-line bg-white p-4 shadow-[0_30px_70px_-50px_rgba(18,35,57,.6)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div role="tablist" aria-label={t("step1")} className="grid w-full grid-flow-col auto-cols-fr rounded-2xl bg-sand p-1.5 sm:inline-grid sm:w-auto">
                {([["general", InfinityIcon], ["pick", Building2]] as const).filter(([m]) => m === "general" || showDesignated).map(([m, Icon]) => {
                  const n = items.filter((it) => (m === "general" ? it.fund : it.project)).length;
                  return (
                    <button key={m} role="tab" type="button" aria-selected={mode === m} onClick={() => switchMode(m)}
                      className={`inline-flex min-h-[46px] items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3 text-[14px] font-extrabold transition-all sm:px-5 sm:text-[15px] ${mode === m ? "bg-deep text-white shadow-[0_10px_24px_-14px_rgba(18,35,57,.8)]" : "text-deep hover:bg-white/60"}`}>
                      <Icon className={`h-4 w-4 ${mode === m ? "text-gold" : "text-burgundy"}`} />{t(`mode_${m}`)}
                      {n > 0 && <span className={`grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] tabular-nums ${mode === m ? "bg-gold text-deep" : "bg-burgundy text-white"}`}>{n}</span>}
                    </button>
                  );
                })}
              </div>
              <button type="button" onClick={() => copyLink(linkFor({ type: mode === "pick" ? "designated" : "general" }))}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-3.5 text-[13px] font-bold text-deep transition-colors hover:border-deep/40 hover:bg-sand">
                <Link2 className="h-4 w-4 text-burgundy" />{t("tabLink")}
              </button>
            </div>
            <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-gray-500">
              {t(`mode_${mode}_d`)}
              <span className="rounded-full bg-gold/25 px-2.5 py-0.5 text-[11.5px] font-extrabold text-deep">{t("multiOk")}</span>
            </p>

            {mode === "general" ? (
              <div className="mt-5">
                <p className="mb-3 text-sm font-extrabold text-deep">{t("stepFund")}</p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
                  {funds.map((f) => {
                    const key = `f:${f.key}`;
                    const qty = qtyOf(key);
                    const on = qty > 0;
                    return (
                      <div key={f.key} className={`group relative flex flex-col overflow-hidden rounded-[20px] border-2 bg-white transition-all ${on ? "border-burgundy shadow-[0_22px_44px_-30px_rgba(166,36,60,.7)]" : "border-line hover:border-deep/30"}`}>
                        <button type="button" aria-pressed={on} onClick={() => toggleLine(key)} className="flex flex-1 flex-col text-start">
                          <span className="relative block aspect-[4/3] w-full bg-sand">
                            <Image src={f.image} alt="" fill sizes="(max-width: 640px) 50vw, 25vw" className="object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
                            <span className="absolute inset-0 bg-gradient-to-t from-deep/50 to-transparent" aria-hidden />
                            <span className={`absolute start-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-full shadow transition-colors ${on ? "bg-burgundy text-white" : "bg-white/90 text-deep/25"}`}><Check className="h-4 w-4" /></span>
                            {f.badge && <span className="absolute bottom-2.5 end-2.5 max-w-[70%] truncate rounded-full bg-gold px-2.5 py-0.5 text-[11px] font-extrabold text-deep shadow">{f.badge}</span>}
                            <span className="absolute bottom-2.5 start-2.5 grid h-9 w-9 place-items-center rounded-xl bg-white/95 text-burgundy shadow"><f.Icon className="h-5 w-5" strokeWidth={1.8} /></span>
                          </span>
                          <span className="flex min-w-0 flex-1 flex-col gap-1 p-3 sm:p-4">
                            <b className="text-[14.5px] font-extrabold leading-snug text-deep sm:text-[15.5px]">{f.name}</b>
                            <span className="line-clamp-2 text-[12px] leading-5 text-gray-500 sm:text-[12.5px]">{f.description}</span>
                            {f.progress != null && (
                              <span className="block pt-1">
                                <span className="block h-1.5 overflow-hidden rounded-full bg-sand"><span className="block h-full rounded-full bg-gradient-to-l from-burgundy to-gold" style={{ width: `${Math.max(f.progress, 2)}%` }} /></span>
                                <span className="mt-1 block text-[11px] font-bold text-gray-500">{t("completed", { percent: f.progress })}</span>
                              </span>
                            )}
                            <span className="mt-auto pt-1.5 text-xs font-extrabold text-deep">
                              <span className="rounded-full bg-sand px-2.5 py-0.5">{t("sharePrice")} <span className="text-burgundy">{money(unitPrice(f.shareUSD))}</span></span>
                            </span>
                            {f.project && <span className="line-clamp-1 hidden text-[11.5px] font-bold text-gray-400 sm:block">{t("fundNow", { title: stripBoldMarkers(f.project.title) })}</span>}
                          </span>
                        </button>
                        <button type="button" aria-label={`${t("cardLink")}: ${f.name}`} title={t("cardLink")} onClick={() => copyLink(linkFor({ type: "general", fund: f.key }))}
                          className="absolute end-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full bg-white/90 text-deep opacity-90 shadow transition hover:bg-white hover:text-burgundy">
                          <Link2 className="h-4 w-4" />
                        </button>
                        {on && cardStepper(key, qty)}
                      </div>
                    );
                  })}
                  {loaded && funds.length === 0 && (
                    <p className="col-span-full rounded-[20px] border border-dashed border-line bg-offwhite px-6 py-8 text-center text-sm text-gray-600">{t("noProjects")}</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {projects.map((p) => {
                  const { pct, raised, goal, left } = stats(p);
                  const key = `p:${p.id}`;
                  const qty = qtyOf(key);
                  const on = qty > 0;
                  return (
                    <div key={p.id} className={`group relative flex flex-col overflow-hidden rounded-[22px] border-2 bg-white transition-all ${on ? "border-burgundy shadow-[0_22px_44px_-30px_rgba(166,36,60,.7)]" : "border-line hover:border-deep/30"}`}>
                      <button type="button" aria-pressed={on} onClick={() => toggleLine(key)} className="flex flex-1 flex-col text-start">
                        <span className="relative block aspect-[16/9] w-full bg-sand">
                          {p.images?.[0] && <Image src={p.images[0]} alt={stripBoldMarkers(p.title)} fill sizes="(max-width: 640px) 100vw, 30vw" className="object-cover transition-transform duration-500 group-hover:scale-[1.03]" />}
                          <span className={`absolute start-3 top-3 grid h-8 w-8 place-items-center rounded-full shadow transition-colors ${on ? "bg-burgundy text-white" : "bg-white/90 text-deep/25"}`}><Check className="h-4 w-4" /></span>
                          <span className="absolute bottom-3 end-3 rounded-full bg-white/95 px-3 py-1 text-xs font-extrabold text-deep shadow">{t("sharePrice")} <span className="text-burgundy">{money(unitPrice(shareUSD(p)))}</span></span>
                        </span>
                        <span className="flex flex-1 flex-col p-4">
                          <b className="line-clamp-2 text-[16px] font-extrabold leading-snug text-deep"><InlineBold text={p.title} /></b>
                          {goal > 0 ? (
                            <span className="mt-auto block pt-3">
                              <span className="block h-2 overflow-hidden rounded-full bg-sand"><span className="block h-full rounded-full bg-gradient-to-l from-burgundy to-gold" style={{ width: `${Math.max(pct, raised > 0 ? 2 : 0)}%` }} /></span>
                              <span className="mt-1.5 flex justify-between gap-2 text-xs font-bold text-gray-500">
                                {raised > 0 ? <span>{t("completed", { percent: pct < 1 ? "<1" : pct })}</span> : <span className="inline-flex items-center gap-1 text-burgundy"><Sparkles className="h-3.5 w-3.5" />{t("beFirst")}</span>}
                                {left != null && <span>{t("sharesLeft", { count: left })}</span>}
                              </span>
                            </span>
                          ) : <span className="mt-auto pt-3 text-xs font-bold text-gray-500">{t("openGoal")}</span>}
                        </span>
                      </button>
                      <button type="button" aria-label={`${t("cardLink")}: ${stripBoldMarkers(p.title)}`} title={t("cardLink")} onClick={() => copyLink(linkFor({ type: "designated", project: p.slug || p.id }))}
                        className="absolute end-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-white/90 text-deep shadow transition hover:bg-white hover:text-burgundy">
                        <Link2 className="h-4 w-4" />
                      </button>
                      {on && cardStepper(key, qty)}
                    </div>
                  );
                })}
                {loaded && projects.length === 0 && (
                  <div className="col-span-full flex flex-col items-center gap-3 rounded-[22px] border border-dashed border-line bg-offwhite px-6 py-10 text-center">
                    <Building2 className="h-8 w-8 text-burgundy" />
                    <p className="max-w-sm text-sm leading-6 text-gray-600">{t("noProjects")}</p>
                    <button type="button" onClick={() => switchMode("general")} className="inline-flex h-11 items-center gap-2 rounded-xl bg-deep px-5 text-sm font-extrabold text-white"><InfinityIcon className="h-4 w-4 text-gold" />{t("mode_general")}</button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Your waqf: one choice keeps the big stepper; several become a list that adds up */}
          <aside id="your-waqf" aria-live="polite" className="relative isolate scroll-mt-28 overflow-hidden rounded-[28px] bg-deep p-6 text-white shadow-[0_40px_80px_-40px_rgba(18,35,57,.75)] lg:sticky lg:top-28">
            <div className="topo-layer -z-10 text-white/[0.07]" aria-hidden />
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-bold text-gold">{t("panelTitle")}</p>
              {items.length > 1 && <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11.5px] font-bold text-ice/85">{t("choices", { count: items.length })}</span>}
            </div>

            {items.length === 0 && (
              <div className="mt-4 flex flex-col items-center gap-3 rounded-[22px] border border-dashed border-white/20 px-5 py-8 text-center">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/10 text-gold"><InfinityIcon className="h-6 w-6" /></span>
                <p className="text-sm leading-6 text-ice/80">{t("emptyBasket")}</p>
              </div>
            )}

            {single && (
              <>
                <div className="mt-3 flex items-center gap-3">
                  <span className="relative grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-white/10">
                    {single.image ? <Image src={single.image} alt="" fill sizes="56px" className="object-cover" /> : <InfinityIcon className="h-7 w-7 text-gold" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className="line-clamp-2 font-extrabold leading-snug">{single.name}</b>
                    <span className="text-xs text-ice/75">{t("perShare", { amount: money(unitPrice(single.unitUSD)) })}</span>
                    {single.fund?.project && <span className="mt-0.5 line-clamp-1 block text-[11px] text-ice/60">{t("fundNow", { title: stripBoldMarkers(single.fund.project.title) })}</span>}
                  </span>
                  <button type="button" aria-label={`${t("remove")}: ${single.name}`} onClick={() => removeLine(single.key)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ice/60 transition-colors hover:bg-white/10 hover:text-white"><X className="h-4 w-4" /></button>
                </div>
                <p className="mt-6 text-xs font-bold text-ice/70">{t("qtyTitle")}</p>
                {(settings?.quickShares?.length ?? 0) > 0 && (
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {settings!.quickShares.slice(0, 4).map((n) => (
                      <button key={n} type="button" aria-pressed={single.qty === n} onClick={() => setLineQty(single.key, n)}
                        className={`h-10 rounded-xl text-sm font-extrabold tabular-nums transition-colors ${single.qty === n ? "bg-gold text-deep" : "bg-white/[0.07] text-white ring-1 ring-white/10 hover:bg-white/15"}`}>{n}</button>
                    ))}
                  </div>
                )}
                <div className="mt-2 flex items-center justify-between gap-3 rounded-[22px] bg-white/[0.07] p-2 ring-1 ring-white/10">
                  <button type="button" aria-label={t("less")} disabled={single.qty <= 1} onClick={() => setLineQty(single.key, single.qty - 1)}
                    className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/10 transition-colors hover:bg-white/20 active:scale-95 disabled:opacity-40"><Minus className="h-6 w-6" /></button>
                  <span className="min-w-0 flex-1 text-center">
                    <b className="block text-4xl font-black tabular-nums text-white">{single.qty}</b>
                    <span className="block text-xs font-bold text-ice/70">{t("sharesWord", { count: single.qty })}</span>
                  </span>
                  <button type="button" aria-label={t("more")} disabled={single.qty >= MAX_SHARES} onClick={() => setLineQty(single.key, single.qty + 1)}
                    className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gold text-deep transition-transform hover:-translate-y-0.5 active:scale-95 disabled:opacity-40"><Plus className="h-6 w-6" /></button>
                </div>
                {single.project && single.project.targetAmount > 0 && <p className="mt-2 text-center text-xs text-ice/70">{t("shareOfProject", { percent: ((single.unitUSD * single.qty) / single.project.targetAmount * 100).toFixed((single.unitUSD * single.qty) / single.project.targetAmount < 0.01 ? 2 : 1) })}</p>}
              </>
            )}

            {items.length > 1 && (
              <ul className="mt-3 max-h-[340px] space-y-2 overflow-y-auto pe-1 [scrollbar-width:thin]">
                {items.map((it) => (
                  <li key={it.key} className="flex items-center gap-2.5 rounded-2xl bg-white/[0.06] p-2 ring-1 ring-white/10">
                    <span className="relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-white/10">
                      {it.image ? <Image src={it.image} alt="" fill sizes="44px" className="object-cover" /> : <InfinityIcon className="h-5 w-5 text-gold" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <b className="line-clamp-1 text-[13.5px] font-extrabold">{it.name}</b>
                      <span className="block text-[11.5px] tabular-nums text-ice/70">{isolateLtr(`${it.qty} × ${money(unitPrice(it.unitUSD))}`)} = <b className="text-gold">{money(lineTotal(it.unitUSD, it.qty))}</b></span>
                    </span>
                    <span className="flex shrink-0 items-center rounded-xl bg-white/[0.08]">
                      <button type="button" aria-label={`${t("less")}: ${it.name}`} disabled={it.qty <= 1} onClick={() => setLineQty(it.key, it.qty - 1)} className="grid h-8 w-8 place-items-center rounded-lg disabled:opacity-35"><Minus className="h-4 w-4" /></button>
                      <span className="w-6 text-center text-sm font-black tabular-nums">{it.qty}</span>
                      <button type="button" aria-label={`${t("more")}: ${it.name}`} disabled={it.qty >= MAX_SHARES} onClick={() => setLineQty(it.key, it.qty + 1)} className="grid h-8 w-8 place-items-center rounded-lg text-gold disabled:opacity-35"><Plus className="h-4 w-4" /></button>
                    </span>
                    <button type="button" aria-label={`${t("remove")}: ${it.name}`} onClick={() => removeLine(it.key)} className="grid h-8 w-6 shrink-0 place-items-center text-ice/50 transition-colors hover:text-white"><X className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-5 flex items-baseline justify-between border-t border-white/10 pt-4">
              <span className="text-sm text-ice/80">{t("panelTotal")}{totalShares > 0 && <span className="text-ice/60"> · {word(totalShares)}</span>}</span>
              <b className="text-3xl font-black text-gold">{money(total)}</b>
            </div>
            <button type="button" disabled={!canGive || adding} onClick={give}
              className="mt-4 inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-gold px-3 text-base font-extrabold text-deep shadow-[0_16px_30px_-16px_rgba(246,188,81,.9)] transition-transform hover:-translate-y-0.5 disabled:opacity-50">
              <Heart className="h-5 w-5 shrink-0" />{t("ctaShares", { shares: t("sharesObj", { count: Math.max(1, totalShares) }), amount: money(total) })}
            </button>
            {items.length > 1 && <p className="mt-2 text-center text-[11.5px] leading-5 text-ice/70">{t("multiPayNote")}</p>}
            <button type="button" disabled={!canGive || adding} onClick={() => void addAllToCart()}
              className="mt-2.5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/[0.06] text-sm font-extrabold text-white transition-colors hover:bg-white/15 disabled:opacity-50">
              <ShoppingCart className="h-4 w-4 text-gold" />{t("addToCart")}
            </button>
            <ul className="mt-4 space-y-1.5 text-[12.5px] text-ice/75">
              <li className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-gold" />{tZ("secure")}</li>
              <li className="flex items-center gap-1.5"><InfinityIcon className="h-4 w-4 text-gold" />{t("trustForever")}</li>
            </ul>
          </aside>
        </div>
      </section>

      {/* Mobile: one bar with what is chosen and the button (one choice keeps its stepper) */}
      {barShown && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 px-3 py-2.5 shadow-[0_-12px_30px_-18px_rgba(18,35,57,.45)] backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-xl items-center gap-2">
            {single ? (
              <div className="flex items-center rounded-2xl bg-sand p-1">
                <button type="button" aria-label={t("less")} disabled={single.qty <= 1} onClick={() => setLineQty(single.key, single.qty - 1)} className="grid h-10 w-10 place-items-center rounded-xl text-deep disabled:opacity-40"><Minus className="h-5 w-5" /></button>
                <span className="w-8 text-center text-lg font-black tabular-nums text-deep">{single.qty}</span>
                <button type="button" aria-label={t("more")} disabled={single.qty >= MAX_SHARES} onClick={() => setLineQty(single.key, single.qty + 1)} className="grid h-10 w-10 place-items-center rounded-xl bg-gold text-deep disabled:opacity-40"><Plus className="h-5 w-5" /></button>
              </div>
            ) : (
              <a href="#your-waqf" className="flex h-12 shrink-0 flex-col justify-center rounded-2xl bg-sand px-3 text-start leading-tight">
                <b className="text-[13px] font-black text-deep">{t("choices", { count: items.length })}</b>
                <span className="text-[11px] font-bold text-gray-500">{word(totalShares)}</span>
              </a>
            )}
            <button type="button" aria-label={t("addToCart")} disabled={adding} onClick={() => void addAllToCart()} className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-line bg-white text-deep disabled:opacity-50"><ShoppingCart className="h-5 w-5" /></button>
            <button type="button" disabled={adding} onClick={give} className="h-12 flex-1 rounded-2xl bg-burgundy px-3 text-sm font-extrabold text-white disabled:opacity-60">{t("cta", { amount: money(total) })}</button>
          </div>
        </div>
      )}

      {/* ── Bir Rumah ── */}
      <section className="bg-sand py-14 sm:py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-5 lg:grid-cols-2 lg:gap-14 lg:px-6">
          <div>
            <SectionHeading eyebrow={t("storyEyebrow")} title={t("storyTitle")} />
            <p className="mt-5 leading-8 text-gray-600">{t("story1")}</p>
            <p className="mt-3 leading-8 text-gray-600">{t("story2")}</p>
            <blockquote className="mt-6 rounded-2xl border border-line bg-white p-5">
              <p className="text-lg font-bold leading-8 text-deep">{t("hadith")}</p>
              <cite className="mt-1 block text-sm font-extrabold not-italic text-burgundy">{t("hadithSource")}</cite>
            </blockquote>
          </div>
          {storyImage && (
            <figure className="relative">
              <div className="relative aspect-[4/3] overflow-hidden rounded-[28px] shadow-[0_30px_60px_-36px_rgba(18,35,57,.6)]">
                <Image src={storyImage} alt={wellProject ? stripBoldMarkers(wellProject.title) : ""} fill sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover" />
              </div>
              <figcaption className="absolute -bottom-5 start-5 inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm font-extrabold text-deep shadow-[0_18px_40px_-24px_rgba(18,35,57,.6)]">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-deep text-gold"><Droplet className="h-5 w-5" /></span>
                {wellProject ? stripBoldMarkers(wellProject.title) : t("storyEyebrow")}
              </figcaption>
            </figure>
          )}
        </div>
      </section>

      {/* ── Rules ── */}
      <section id="rules" className="scroll-mt-28 py-14 sm:py-20">
        <div className="mx-auto max-w-7xl px-5 lg:px-6">
          <SectionHeading eyebrow={t("rulesEyebrow")} title={t("rulesTitle")} align="center" />
          <ol className="mx-auto mt-10 grid max-w-5xl gap-4 md:grid-cols-3">
            {([[InfinityIcon, 1], [Lock, 2], [ShieldCheck, 3]] as const).map(([Icon, i]) => (
              <li key={i} className="flex items-start gap-4 rounded-2xl border border-line bg-white p-5">
                <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-deep text-gold"><Icon className="h-6 w-6" strokeWidth={1.8} /><span className="absolute -end-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-gold text-[11px] font-black text-deep">{i}</span></span>
                <span><b className="block font-extrabold text-deep">{t(`rule${i}`)}</b><span className="mt-0.5 block text-sm leading-6 text-gray-500">{t(`rule${i}_d`)}</span></span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── Trust (same timeless band as the zakat page) ── */}
      <section className="relative overflow-hidden bg-deep py-14 text-white sm:py-16">
        <div className="topo-layer text-white/[0.05]" aria-hidden />
        <div className="relative mx-auto max-w-7xl px-5 lg:px-6">
          <SectionHeading tone="dark" eyebrow={tZ("trustEyebrow")} title={tZ("trustTitle")} />
          <div className="mt-8 grid grid-cols-3 gap-3 sm:gap-6">
            {[[String(new Date().getFullYear() - 1961), tZ("stat1")], ["23", tZ("stat2")], ["7", tZ("stat3")]].map(([n, l]) => (
              <div key={l} className="border-t-2 border-white/15 pt-4"><b className="block text-xl font-black text-gold sm:text-4xl" dir="ltr" style={{ textAlign: "end" }}>{n}</b><span className="text-xs text-white/70 sm:text-sm">{l}</span></div>
            ))}
          </div>
          <p className="mt-8 flex items-center gap-2 text-sm text-white/70"><ShieldCheck className="h-4 w-4 text-gold" />{tZ("trustNote")}</p>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section className="py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-5">
          <SectionHeading eyebrow={t("faqEyebrow")} title={t("faqTitle")} align="center" />
          <div className="mt-8 grid items-start gap-3 lg:grid-cols-2">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <details key={i} className="group rounded-2xl border border-line bg-white px-5 transition-shadow open:shadow-[0_18px_40px_-30px_rgba(18,35,57,.5)]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-4 font-extrabold text-deep">{t(`q${i}`)}<span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sand text-lg leading-none text-burgundy transition-transform group-open:rotate-45">+</span></summary>
                <p className="pb-4 leading-7 text-gray-600">{t(`a${i}`)}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {open && giveCategory && (
        <DonationDialog isOpen onClose={() => setOpen(false)} categoryId={giveCategory.id} categoryName={single?.fund ? single.fund.name : giveCategory.name} categoryImage={giveCategory.image ?? undefined} initialDonationAmount={Math.round(total * 100) / 100} note={waqfNote} />
      )}
      {open && giveCampaign && (
        <DonationDialog
          isOpen
          onClose={() => setOpen(false)}
          note={waqfNote}
          campaignId={giveCampaign.id}
          campaignTitle={giveCampaign.title}
          campaignImage={giveCampaign.images?.[0]}
          targetAmount={giveCampaign.targetAmount}
          amountRaised={giveCampaign.currentAmount}
          fundraisingMode="AMOUNT"
          goalType={giveCampaign.goalType}
          sharePriceUSD={null}
          suggestedDonations={giveCampaign.suggestedDonations ?? null}
          suggestedTeamSupport={giveCampaign.suggestedTeamSupport ?? null}
          initialDonationAmount={Math.round(total * 100) / 100}
        />
      )}
    </main>
  );
}
