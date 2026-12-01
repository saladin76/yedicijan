/**
 * The homepage's arrangement, as the dashboard configures it
 * (`/dashboard/homepage-layout`): which sections show, in what order, and for
 * every section that lists things (projects, category chips, news) which items
 * it shows and how they are ranked.
 *
 * Ported from Minber al-Aqsa's `lib/minbar/home-layout.ts` and adapted to
 * Yedicihan's own homepage ("Seven Worlds" redesign): the sections below are
 * Yedicihan's sections, not Minber's.
 *
 * Not content. Every item is still written in its own dashboard page; this
 * document only picks and orders. Stored as one JSON document on
 * `GlobalSettings.homeLayout`; null means "the defaults below", and the
 * defaults reproduce the homepage exactly as it was before the setting existed
 * (same order, same items, same requests).
 *
 * Pure (no Prisma, no React) so the same parse runs on the server (page
 * render, API) and in the browser (dashboard form):
 *   · `parseHomeLayout` is TOLERANT. An unknown section is dropped, a section
 *     added to the code after the row was saved is slotted in at its default
 *     place, a bad list setting falls back to its default. A bad row must
 *     never blank the homepage.
 *   · `validateHomeLayoutBody` is STRICT. The dashboard's PUT is refused with
 *     a message when it would save something the page cannot honour.
 */

/* ── Sections ────────────────────────────────────────────────────────────── */

/**
 * The movable sections, in the approved design's order (the order
 * `HomePageContent` rendered them before this setting existed). The hero and
 * the quick-donation band are not here: the band sits "right under the hero"
 * by design, so those two stay at the top and are shown as locked rows. The
 * floating donations ticker and the phone donate bar are not sections.
 */
export const HOME_SECTION_IDS = ["sevenWorlds", "projects", "reach", "howItWorks", "trust", "news"] as const;
export type HomeSectionId = (typeof HOME_SECTION_IDS)[number];

/** The lists a section may own; each has its own pick-and-rank settings. */
export const HOME_LIST_IDS = ["projects", "categories", "posts"] as const;
export type HomeListId = (typeof HOME_LIST_IDS)[number];

export type HomeSectionKind = "list" | "static";

export interface HomeSectionMeta {
  label: string;
  description: string;
  kind: HomeSectionKind;
  /** The lists this section renders, in the order it renders them. */
  lists: HomeListId[];
  /** Where the section's items (or its own settings) are edited. */
  editHref?: string;
}

export const HOME_SECTIONS: Record<HomeSectionId, HomeSectionMeta> = {
  sevenWorlds: { label: "سبعة مجالات للعطاء", description: "مجالات عملنا السبعة حول شعار «7» ومعنى اسم الجمعية.", kind: "static", lists: [] },
  projects: {
    label: "مشاريع مفتوحة الآن",
    description: "بطاقات المشاريع وروابط الحملات والدول فوقها، مع زر «كل المشاريع».",
    kind: "list",
    lists: ["projects", "categories"],
    editHref: "/dashboard/campaigns",
  },
  reach: { label: "أين نعمل", description: "عدد الدول التي نعمل فيها ونص الانتشار.", kind: "static", lists: [] },
  howItWorks: { label: "كيف يصل تبرعك؟", description: "خطوات الشفافية الأربع مع صورتين من المشاريع.", kind: "static", lists: [] },
  trust: { label: "شريط الثقة", description: "علامات الثقة والبنوك التي نتعامل معها.", kind: "static", lists: [] },
  news: { label: "آخر الأخبار", description: "أحدث مقالات المدونة.", kind: "list", lists: ["posts"], editHref: "/dashboard/blog" },
};

/* ── Lists ───────────────────────────────────────────────────────────────── */

/**
 *   · auto    the first `limit` items, ranked by `sort`;
 *   · manual  exactly `ids`, in that order;
 *   · pinned  `ids` first, in that order, then the rest ranked by `sort`
 *             until `limit` is reached.
 */
export type HomeListMode = "auto" | "manual" | "pinned";
export const HOME_LIST_MODES: readonly HomeListMode[] = ["auto", "manual", "pinned"];

/**
 *   · default       the order the item's own dashboard page sets (the project
 *                   priority then newest, the category order);
 *   · newest/oldest by creation time;
 *   · mostRaised    projects: the most money raised;
 *   · mostProgress  projects: the highest share of the goal reached;
 *   · mostProjects  categories: the most active projects.
 */
export type HomeListSort = "default" | "newest" | "oldest" | "mostRaised" | "mostProgress" | "mostProjects";

export const HOME_SORT_LABELS: Record<HomeListSort, string> = {
  default: "ترتيب لوحة التحكم",
  newest: "الأحدث أولًا",
  oldest: "الأقدم أولًا",
  mostRaised: "الأكثر تبرعات",
  mostProgress: "الأقرب لاكتمال الهدف",
  mostProjects: "الأكثر مشاريع",
};

export interface HomeListConfig {
  /** Off hides this list only (for a section with two lists). */
  show: boolean;
  mode: HomeListMode;
  sort: HomeListSort;
  /** How many to show; 0 = all of them. Ignored in manual mode. */
  limit: number;
  /** Item ids for manual and pinned modes, in priority order. */
  ids: string[];
}

export interface HomeListMeta {
  label: string;
  sorts: HomeListSort[];
  /** The count the homepage showed before this setting existed. */
  defaultLimit: number;
}

export const HOME_LISTS: Record<HomeListId, HomeListMeta> = {
  projects: { label: "بطاقات المشاريع", sorts: ["default", "newest", "oldest", "mostRaised", "mostProgress"], defaultLimit: 6 },
  categories: { label: "روابط الحملات والدول", sorts: ["default", "newest", "oldest", "mostProjects"], defaultLimit: 6 },
  posts: { label: "الأخبار", sorts: ["newest", "oldest"], defaultLimit: 3 },
};

/** The most any one list may show, so a typo cannot put 10 000 cards on the page. */
export const HOME_LIST_MAX_LIMIT = 60;
/** The most items a manual or pinned list may name. */
export const HOME_LIST_MAX_IDS = 60;

/* ── The document ────────────────────────────────────────────────────────── */

export interface HomeSectionSetting {
  id: HomeSectionId;
  enabled: boolean;
}

export interface HomeLayoutConfig {
  /** Every movable section exactly once, in display order. */
  sections: HomeSectionSetting[];
  lists: Record<HomeListId, HomeListConfig>;
}

export function defaultListConfig(id: HomeListId): HomeListConfig {
  const meta = HOME_LISTS[id];
  return { show: true, mode: "auto", sort: meta.sorts[0], limit: meta.defaultLimit, ids: [] };
}

export function defaultHomeLayout(): HomeLayoutConfig {
  return {
    sections: HOME_SECTION_IDS.map((id) => ({ id, enabled: true })),
    lists: Object.fromEntries(HOME_LIST_IDS.map((id) => [id, defaultListConfig(id)])) as Record<HomeListId, HomeListConfig>,
  };
}

export const DEFAULT_HOME_LAYOUT: HomeLayoutConfig = defaultHomeLayout();

const isSectionId = (v: unknown): v is HomeSectionId => typeof v === "string" && (HOME_SECTION_IDS as readonly string[]).includes(v);
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function parseList(id: HomeListId, raw: unknown): HomeListConfig {
  const base = defaultListConfig(id);
  if (!isObject(raw)) return base;
  const meta = HOME_LISTS[id];
  const mode = HOME_LIST_MODES.includes(raw.mode as HomeListMode) ? (raw.mode as HomeListMode) : base.mode;
  const sort = meta.sorts.includes(raw.sort as HomeListSort) ? (raw.sort as HomeListSort) : base.sort;
  const n = Number(raw.limit);
  const limit = Number.isInteger(n) && n >= 0 ? Math.min(n, HOME_LIST_MAX_LIMIT) : base.limit;
  const ids = Array.isArray(raw.ids)
    ? [...new Set(raw.ids.filter((x): x is string => typeof x === "string" && x.trim() !== ""))].slice(0, HOME_LIST_MAX_IDS)
    : [];
  return { show: raw.show !== false, mode, sort, limit, ids };
}

/** Tolerant read: whatever is stored, a complete, renderable layout comes back. */
export function parseHomeLayout(raw: unknown): HomeLayoutConfig {
  const fallback = defaultHomeLayout();
  if (!isObject(raw)) return fallback;

  const seen = new Set<HomeSectionId>();
  const sections: HomeSectionSetting[] = [];
  if (Array.isArray(raw.sections)) {
    for (const s of raw.sections) {
      if (!isObject(s) || !isSectionId(s.id) || seen.has(s.id)) continue;
      seen.add(s.id);
      sections.push({ id: s.id, enabled: s.enabled !== false });
    }
  }
  /* A section the stored row does not know about (added to the code later)
     goes in right after the section that precedes it in the default order,
     so a new section lands where the design puts it, not at the bottom. */
  HOME_SECTION_IDS.forEach((id, index) => {
    if (seen.has(id)) return;
    seen.add(id);
    const before = HOME_SECTION_IDS.slice(0, index).reverse().find((prev) => sections.some((s) => s.id === prev));
    const at = before ? sections.findIndex((s) => s.id === before) + 1 : 0;
    sections.splice(at, 0, { id, enabled: true });
  });

  const lists = isObject(raw.lists) ? raw.lists : {};
  return {
    sections,
    lists: Object.fromEntries(HOME_LIST_IDS.map((id) => [id, parseList(id, lists[id])])) as Record<HomeListId, HomeListConfig>,
  };
}

/** Strict read for the PUT: throws a message the dashboard shows as-is. */
export function validateHomeLayoutBody(body: unknown): HomeLayoutConfig {
  if (!isObject(body)) throw new Error("الإعدادات غير صالحة");
  if (!Array.isArray(body.sections)) throw new Error("ترتيب الأقسام مفقود");
  const ids = body.sections.map((s) => (isObject(s) ? s.id : undefined));
  for (const id of ids) {
    if (!isSectionId(id)) throw new Error(`قسم غير معروف: ${String(id)}`);
  }
  if (new Set(ids).size !== ids.length) throw new Error("قسم مكرر في الترتيب");

  const lists = isObject(body.lists) ? body.lists : {};
  for (const id of HOME_LIST_IDS) {
    const raw = lists[id];
    if (raw === undefined) continue;
    if (!isObject(raw)) throw new Error(`إعدادات «${HOME_LISTS[id].label}» غير صالحة`);
    if (raw.mode !== undefined && !HOME_LIST_MODES.includes(raw.mode as HomeListMode)) throw new Error(`طريقة عرض غير معروفة في «${HOME_LISTS[id].label}»`);
    if (raw.sort !== undefined && !HOME_LISTS[id].sorts.includes(raw.sort as HomeListSort)) throw new Error(`ترتيب غير متاح في «${HOME_LISTS[id].label}»`);
    if (raw.limit !== undefined) {
      const n = Number(raw.limit);
      if (!Number.isInteger(n) || n < 0 || n > HOME_LIST_MAX_LIMIT) throw new Error(`عدد العناصر في «${HOME_LISTS[id].label}» يجب أن يكون بين 0 و${HOME_LIST_MAX_LIMIT}`);
    }
    if (raw.ids !== undefined && (!Array.isArray(raw.ids) || raw.ids.length > HOME_LIST_MAX_IDS)) {
      throw new Error(`يمكن اختيار ${HOME_LIST_MAX_IDS} عنصرًا على الأكثر في «${HOME_LISTS[id].label}»`);
    }
    if (raw.mode === "manual" && raw.show !== false && Array.isArray(raw.ids) && raw.ids.length === 0) {
      throw new Error(`اختر عنصرًا واحدًا على الأقل في «${HOME_LISTS[id].label}» أو غيّر طريقة العرض`);
    }
  }
  return parseHomeLayout(body);
}

/** The sections to render, in order, with the hidden ones left out. */
export function visibleSections(layout: HomeLayoutConfig): HomeSectionId[] {
  return layout.sections.filter((s) => s.enabled).map((s) => s.id);
}

/** Whether a list is exactly as designed (then the homepage renders it exactly as before). */
export function isDefaultList(id: HomeListId, config: HomeListConfig): boolean {
  const d = defaultListConfig(id);
  return (
    config.show === d.show &&
    config.mode === d.mode &&
    config.sort === d.sort &&
    config.limit === d.limit &&
    config.ids.length === 0
  );
}

/* ── Applying a list's settings ──────────────────────────────────────────── */

/**
 * Creation time of a MongoDB ObjectId, in ms. Every model here is keyed by
 * one, which gives "newest/oldest" for every list without a second query.
 */
export function objectIdTime(id: string): number {
  return /^[0-9a-f]{24}$/i.test(id) ? parseInt(id.slice(0, 8), 16) * 1000 : 0;
}

export interface ListItemFacts {
  id: string;
  /** Overrides the id's own timestamp (posts carry their publication date). */
  createdAt?: number;
  raised?: number;
  /** 0–1; projects with no goal have none. */
  progress?: number;
  projectCount?: number;
}

function ranked<T>(items: T[], sort: HomeListSort, facts: (item: T) => ListItemFacts): T[] {
  if (sort === "default") return items;
  const time = (item: T) => facts(item).createdAt ?? objectIdTime(facts(item).id);
  const key: Record<Exclude<HomeListSort, "default">, (a: T, b: T) => number> = {
    newest: (a, b) => time(b) - time(a),
    oldest: (a, b) => time(a) - time(b),
    mostRaised: (a, b) => (facts(b).raised ?? 0) - (facts(a).raised ?? 0),
    mostProgress: (a, b) => (facts(b).progress ?? -1) - (facts(a).progress ?? -1),
    mostProjects: (a, b) => (facts(b).projectCount ?? 0) - (facts(a).projectCount ?? 0),
  };
  /* Array.prototype.sort is stable, so ties keep the dashboard's order. */
  return [...items].sort(key[sort]);
}

/**
 * The items one list shows, from every candidate in its dashboard order.
 * Ids that no longer resolve (deleted, deactivated) are skipped, so a stale
 * selection degrades to a shorter list, never an error.
 */
export function applyHomeList<T>(items: T[], config: HomeListConfig, facts: (item: T) => ListItemFacts): T[] {
  if (!config.show) return [];
  const byId = new Map(items.map((item) => [facts(item).id, item]));
  const picked = config.ids.map((id) => byId.get(id)).filter((item): item is T => item !== undefined);
  if (config.mode === "manual") return picked;

  const take = (list: T[]) => (config.limit > 0 ? list.slice(0, config.limit) : list);
  if (config.mode === "auto") return take(ranked(items, config.sort, facts));

  const pinned = new Set(picked);
  return take([...picked, ...ranked(items.filter((item) => !pinned.has(item)), config.sort, facts)]);
}

/**
 * One candidate as the dashboard lists it (`GET /api/home-layout/options`),
 * in the list's dashboard order. It carries the same facts the homepage ranks
 * by, so the dashboard previews a list with `applyHomeList` itself.
 */
export interface HomeListOption extends ListItemFacts {
  title: string;
  /** A short second line: the goal, the project count, the date… */
  subtitle?: string;
  image?: string | null;
}

export type HomeListOptions = Record<HomeListId, HomeListOption[]>;

/* ── Yedicihan's homepage requests ───────────────────────────────────────── */

/**
 * The four requests the homepage made before this setting existed. They do
 * not change with the layout: the hero, the quick-donation band and the
 * "how it works" pictures read the same projects whatever the layout says.
 */
export function homeDefaultPaths(locale: string) {
  return {
    slides: `/api/slides?locale=${locale}`,
    campaigns: `/api/campaigns?limit=6&sortBy=priority&locale=${locale}`,
    categories: `/api/categories?locale=${locale}&limit=12&sortBy=order`,
    posts: `/api/posts?locale=${locale}&limit=3`,
  };
}

/** How many candidates a customised list reads (the public APIs' own caps). */
export const HOME_POOL_SIZE = { projects: 100, categories: 100, posts: 100 } as const;

/**
 * The extra requests a customised layout needs: a list whose settings can be
 * served from the default request needs none. With the default layout this
 * is `{}`, so the homepage makes exactly the requests it always made.
 */
export function homePoolPaths(locale: string, layout: HomeLayoutConfig): Partial<Record<HomeListId, string>> {
  const { lists } = layout;
  const out: Partial<Record<HomeListId, string>> = {};
  const servedBy = (cfg: HomeListConfig, sort: HomeListSort, fetched: number) =>
    !cfg.show || (cfg.mode === "auto" && cfg.sort === sort && cfg.limit > 0 && cfg.limit <= fetched);

  if (!isDefaultList("projects", lists.projects) && !servedBy(lists.projects, "default", 6)) {
    out.projects = `/api/campaigns?limit=${HOME_POOL_SIZE.projects}&sortBy=priority&locale=${locale}`;
  }
  if (!isDefaultList("categories", lists.categories) && !servedBy(lists.categories, "default", 12)) {
    out.categories = `/api/categories?locale=${locale}&limit=${HOME_POOL_SIZE.categories}&sortBy=order&counts=true&activeCounts=true`;
  }
  if (!isDefaultList("posts", lists.posts) && !servedBy(lists.posts, "newest", 3)) {
    out.posts = `/api/posts?locale=${locale}&limit=${HOME_POOL_SIZE.posts}`;
  }
  return out;
}

type WithId = { id: string };
type ProjectLike = WithId & { currentAmount?: number | null; targetAmount?: number | null; progress?: number | null; createdAt?: string | Date | null };
type CategoryLike = WithId & { campaignCount?: number | null };
type PostLike = WithId & { createdAt?: string | Date | null };

const timeOf = (v: string | Date | null | undefined) => {
  if (!v) return undefined;
  const t = new Date(v).getTime();
  return Number.isNaN(t) ? undefined : t;
};

export const projectFacts = (p: ProjectLike): ListItemFacts => ({
  id: p.id,
  createdAt: timeOf(p.createdAt),
  raised: Number(p.currentAmount) || 0,
  progress:
    typeof p.progress === "number" && Number.isFinite(p.progress)
      ? p.progress / 100
      : p.targetAmount && p.targetAmount > 0
        ? (Number(p.currentAmount) || 0) / p.targetAmount
        : undefined,
});
export const categoryFacts = (c: CategoryLike): ListItemFacts => ({ id: c.id, projectCount: Number(c.campaignCount) || 0 });
export const postFacts = (p: PostLike): ListItemFacts => ({ id: p.id, createdAt: timeOf(p.createdAt) });

/**
 * The lists the homepage renders, picked and ranked by the layout. A list
 * left as designed comes back `undefined`: the homepage then renders it from
 * the default request exactly as before. A customised list is resolved from
 * its pool (or, when the pool request failed, from the default request).
 */
export function resolveHomeLists<P extends ProjectLike, C extends CategoryLike, Po extends PostLike>(
  layout: HomeLayoutConfig,
  data: { campaigns: P[]; categories: C[]; posts: Po[]; pools?: { projects?: P[]; categories?: C[]; posts?: Po[] } },
): { projects?: P[]; categories?: C[]; posts?: Po[] } {
  const { lists } = layout;
  const pool = <T>(fromPool: T[] | undefined, fallback: T[]) => (fromPool && fromPool.length > 0 ? fromPool : fallback);
  return {
    projects: isDefaultList("projects", lists.projects)
      ? undefined
      : applyHomeList(pool(data.pools?.projects, data.campaigns), lists.projects, projectFacts),
    categories: isDefaultList("categories", lists.categories)
      ? undefined
      : applyHomeList(pool(data.pools?.categories, data.categories), lists.categories, categoryFacts),
    posts: isDefaultList("posts", lists.posts) ? undefined : applyHomeList(pool(data.pools?.posts, data.posts), lists.posts, postFacts),
  };
}
