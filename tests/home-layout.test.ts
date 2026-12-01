// /dashboard/homepage-layout (ported from Minber al-Aqsa, adapted to Yedicihan's "Seven Worlds" home).
// The key promise: with no saved layout (or a broken / partial one) the public home is exactly
// today's home — same section order, same items, same requests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  DEFAULT_HOME_LAYOUT,
  HOME_SECTION_IDS,
  applyHomeList,
  defaultListConfig,
  homeDefaultPaths,
  homePoolPaths,
  parseHomeLayout,
  resolveHomeLists,
  validateHomeLayoutBody,
  visibleSections,
  type HomeLayoutConfig,
} from "../lib/minbar/home-layout";
import { move } from "../app/(dashboard)/dashboard/homepage-layout/_components/reorder";

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");
const TODAY_ORDER = ["sevenWorlds", "projects", "reach", "howItWorks", "trust", "news"];

const campaigns = Array.from({ length: 6 }, (_, i) => ({ id: `c${i}`, currentAmount: i * 10, targetAmount: 100, createdAt: `2026-01-0${i + 1}` }));
const categories = Array.from({ length: 12 }, (_, i) => ({ id: `k${i}`, name: `cat ${i}` }));
const posts = Array.from({ length: 3 }, (_, i) => ({ id: `p${i}`, createdAt: `2026-02-0${3 - i}` }));

test("default layout = today's section order, every section visible", () => {
  assert.deepEqual([...HOME_SECTION_IDS], TODAY_ORDER);
  for (const raw of [null, undefined, "x", 42, [], {}, { sections: "nope" }, { sections: [{ id: "verse" }, { id: "events" }] }]) {
    const layout = parseHomeLayout(raw);
    assert.deepEqual(visibleSections(layout), TODAY_ORDER, `raw=${JSON.stringify(raw)}`);
    assert.deepEqual(layout, DEFAULT_HOME_LAYOUT);
  }
});

test("default layout = today's requests and today's items", () => {
  assert.deepEqual(homeDefaultPaths("tr"), {
    slides: "/api/slides?locale=tr",
    campaigns: "/api/campaigns?limit=6&sortBy=priority&locale=tr",
    categories: "/api/categories?locale=tr&limit=12&sortBy=order",
    posts: "/api/posts?locale=tr&limit=3",
  });
  assert.deepEqual(homePoolPaths("tr", parseHomeLayout(null)), {}, "no extra request with the default layout");
  const lists = resolveHomeLists(parseHomeLayout(null), { campaigns, categories, posts });
  assert.deepEqual(lists, { projects: undefined, categories: undefined, posts: undefined }, "every list renders as designed");
});

test("the home page and HomePageContent use the layout without changing the default render", () => {
  const content = read("app/[locale]/_components/homepage/HomePageContent.tsx");
  const order = content.match(/const DESIGN_ORDER: readonly HomeSectionId\[\] = \[([^\]]+)\]/);
  assert.ok(order, "DESIGN_ORDER constant");
  assert.deepEqual(order[1].split(",").map((s) => s.trim().replace(/"/g, "")), TODAY_ORDER);
  // Hero and quick-donation band stay first, then the movable sections, then the floating widgets.
  const hero = content.indexOf("<HomeHero");
  const band = content.indexOf("<QuickDonateBand");
  const map = content.indexOf("sections.map((id)");
  const ticker = content.indexOf("<LiveDonationsTicker />");
  assert.ok(hero > 0 && hero < band && band < map && map < ticker);
  // Default lists = today's slices.
  assert.match(content, /const chips = categoryLinks \?\? categories\.slice\(0, 6\);/);
  assert.match(content, /const cards = projectCards \?\? initialCampaigns\.slice\(0, 6\);/);
  assert.match(content, /const news = newsPosts \?\? posts\.slice\(0, 3\);/);
  assert.doesNotMatch(content, /^import (?!type )[^;]*from "@\/lib\/minbar\/home-layout"/m, "type-only import in the client bundle");
  assert.match(content, /import type \{ HomeSectionId \} from "@\/lib\/minbar\/home-layout";/);

  const page = read("app/[locale]/page.tsx");
  assert.match(page, /readHomeLayout\(\)/);
  assert.match(page, /sections=\{visibleSections\(layout\)\}/);
  for (const k of ["slides", "campaigns", "categories", "posts"]) assert.match(page, new RegExp(`\\$\\{base\\}\\$\\{paths\\.${k}\\}`));
});

test("parse is tolerant: unknown sections dropped, missing ones slotted at their design place", () => {
  const layout = parseHomeLayout({
    sections: [{ id: "news" }, { id: "bogus" }, { id: "reach", enabled: false }, { id: "news" }, { id: "sevenWorlds" }],
    lists: { projects: { mode: "weird", sort: "mostRaised", limit: 999, ids: ["a", "a", "", 3, "b"] } },
  });
  assert.deepEqual(layout.sections.map((s) => s.id), ["news", "reach", "howItWorks", "trust", "sevenWorlds", "projects"]);
  assert.deepEqual(visibleSections(layout), ["news", "howItWorks", "trust", "sevenWorlds", "projects"]);
  assert.deepEqual(layout.lists.projects, { show: true, mode: "auto", sort: "mostRaised", limit: 60, ids: ["a", "b"] });
  assert.deepEqual(layout.lists.posts, defaultListConfig("posts"));
});

test("validate is strict", () => {
  const ok: HomeLayoutConfig = parseHomeLayout(null);
  assert.deepEqual(validateHomeLayoutBody(ok), ok);
  assert.throws(() => validateHomeLayoutBody({}), /ترتيب الأقسام مفقود/);
  assert.throws(() => validateHomeLayoutBody({ sections: [{ id: "events" }] }), /قسم غير معروف/);
  assert.throws(() => validateHomeLayoutBody({ sections: [{ id: "news" }, { id: "news" }] }), /قسم مكرر/);
  assert.throws(() => validateHomeLayoutBody({ sections: [], lists: { posts: { sort: "mostRaised" } } }), /ترتيب غير متاح/);
  assert.throws(() => validateHomeLayoutBody({ sections: [], lists: { projects: { limit: 61 } } }), /بين 0 و60/);
  assert.throws(() => validateHomeLayoutBody({ sections: [], lists: { projects: { mode: "manual", ids: [] } } }), /عنصرًا واحدًا على الأقل/);
});

test("applyHomeList: auto, manual, pinned, hidden", () => {
  const facts = (p: (typeof campaigns)[number]) => ({ id: p.id, raised: p.currentAmount });
  const base = defaultListConfig("projects");
  assert.deepEqual(applyHomeList(campaigns, { ...base, limit: 2 }, facts).map((c) => c.id), ["c0", "c1"]);
  assert.deepEqual(applyHomeList(campaigns, { ...base, sort: "mostRaised", limit: 2 }, facts).map((c) => c.id), ["c5", "c4"]);
  assert.deepEqual(applyHomeList(campaigns, { ...base, mode: "manual", ids: ["c3", "gone", "c1"] }, facts).map((c) => c.id), ["c3", "c1"]);
  assert.deepEqual(applyHomeList(campaigns, { ...base, mode: "pinned", ids: ["c4"], limit: 3 }, facts).map((c) => c.id), ["c4", "c0", "c1"]);
  assert.deepEqual(applyHomeList(campaigns, { ...base, show: false }, facts), []);
});

test("a customised list reads a pool only when the default request cannot serve it", () => {
  const layout = parseHomeLayout(null);
  // Fewer projects, same ranking: served by today's 6-project request.
  layout.lists.projects = { ...layout.lists.projects, limit: 4 };
  // Pinned news: needs the pool.
  layout.lists.posts = { ...layout.lists.posts, mode: "pinned", ids: ["p2"] };
  assert.deepEqual(homePoolPaths("ar", layout), { posts: "/api/posts?locale=ar&limit=100" });

  const lists = resolveHomeLists(layout, { campaigns, categories, posts, pools: { posts: [] } });
  assert.deepEqual(lists.projects?.map((c) => c.id), ["c0", "c1", "c2", "c3"]);
  assert.equal(lists.categories, undefined);
  assert.deepEqual(lists.posts?.map((p) => p.id), ["p2", "p0", "p1"], "empty pool falls back to the default request");
});

test("reorder helper (dashboard)", () => {
  assert.deepEqual(move(["a", "b", "c"], 0, 2), ["b", "c", "a"]);
  const same = ["a"];
  assert.equal(move(same, 0, 5), same);
});

test("dashboard wiring: route, sidebar entry, permission, redirects", () => {
  assert.match(read("lib/dashboard/nav-config.ts"), /title: "ترتيب الصفحة الرئيسية", href: "\/dashboard\/homepage-layout"/);
  assert.match(read("lib/dashboard/permissions.ts"), /\{ prefix: "\/dashboard\/homepage-layout", key: "siteContent" \}/);
  assert.match(read("app/api/home-layout/route.ts"), /requireAdminOrDashboardPermission\(session, "siteContent"\)/);
  assert.match(read("app/api/home-layout/route.ts"), /invalidateHomeLayoutCache\(\)/);
  const schema = read("prisma/schema.prisma");
  const gs = schema.slice(schema.indexOf("model GlobalSettings {"));
  assert.match(gs.slice(0, gs.search(/\r?\n\}/)), /\n\s*homeLayout\s+Json\?/);
  assert.match(read("app/(dashboard)/dashboard/communication/inbox/page.tsx"), /redirect\("\/dashboard\/communication\/conversations"\)/);
  assert.match(read("app/(dashboard)/dashboard/archive/[...archivePath]/page.tsx"), /redirect\("\/dashboard\/archive"\)/);
  assert.ok(read("app/(dashboard)/dashboard/archive/page.tsx").length > 0, "live archive home kept");
});
