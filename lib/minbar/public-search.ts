import "server-only";

import { prisma } from "@/lib/prisma";
import { swr } from "@/lib/server/swr-cache";
import { miaPath } from "@/lib/minbar/routes";

export type PublicSearchItem = {
  id: string;
  type: "project" | "article";
  title: string;
  summary: string;
  href: string;
  image: string | null;
};

const CATALOGUE_LIMIT = 500;

/**
 * Published, public catalogue metadata only: active campaigns and published posts. Drafts,
 * inactive (soft-deleted) campaigns, donations and donor data are never read here.
 */
function searchableContent(locale: string): Promise<PublicSearchItem[]> {
  return swr(`search:catalogue:${locale}`, 60_000, () => loadSearchableContent(locale));
}

async function loadSearchableContent(locale: string): Promise<PublicSearchItem[]> {
  const [campaigns, posts] = await Promise.all([
    prisma.campaign.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "desc" },
      take: CATALOGUE_LIMIT,
      select: {
        id: true,
        slug: true,
        title: true,
        description: true,
        images: true,
        translations: {
          where: { locale },
          take: 1,
          select: { title: true, description: true, slug: true },
        },
      },
    }),
    prisma.post.findMany({
      where: { published: true },
      orderBy: { createdAt: "desc" },
      take: CATALOGUE_LIMIT,
      select: {
        id: true,
        slug: true,
        title: true,
        description: true,
        image: true,
        translations: {
          where: { locale },
          take: 1,
          select: { title: true, description: true, image: true, slug: true },
        },
      },
    }),
  ]);

  const projectItems = campaigns.map((c): PublicSearchItem => {
    const tr = c.translations[0];
    return {
      id: `project-${c.id}`,
      type: "project",
      title: tr?.title || c.title || "",
      summary: tr?.description || c.description || "",
      href: miaPath("projectDetail", locale, tr?.slug || c.slug || c.id),
      image: c.images[0] ?? null,
    };
  });

  const articleItems = posts.map((p): PublicSearchItem => {
    const tr = p.translations[0];
    const slug = tr?.slug || p.slug || p.id;
    return {
      id: `article-${p.id}`,
      type: "article",
      title: tr?.title || p.title || "",
      summary: tr?.description || p.description || "",
      href: `${miaPath("blog", locale)}/${encodeURIComponent(slug)}`,
      image: tr?.image || p.image || null,
    };
  });

  return [...projectItems, ...articleItems];
}

export function normalizeSearchText(text: string): string {
  return text.normalize("NFKD")
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLocaleLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export async function searchPublicContent(
  locale: string,
  rawQuery: string,
  take = 24,
): Promise<PublicSearchItem[]> {
  const query = rawQuery.trim().slice(0, 90);
  if (query.length < 2) return [];
  const terms = normalizeSearchText(query).split(" ").filter(Boolean);
  if (!terms.length) return [];
  const entries = await searchableContent(locale);
  const ranked: Array<{ item: PublicSearchItem; score: number }> = [];
  for (const item of entries) {
    const title = normalizeSearchText(item.title);
    const summary = normalizeSearchText(item.summary);
    if (!terms.every((term) => title.includes(term) || summary.includes(term))) continue;
    const score = (title === terms.join(" ") ? 20 : 0)
      + (title.startsWith(terms[0]) ? 10 : 0)
      + terms.filter((term) => title.includes(term)).length * 4
      + (item.type === "project" ? 1 : 0);
    ranked.push({ item, score });
  }
  ranked.sort((a, b) => b.score - a.score);
  return ranked.slice(0, Math.min(Math.max(take, 1), 60)).map((entry) => entry.item);
}
