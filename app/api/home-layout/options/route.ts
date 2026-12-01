import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { prisma } from "@/lib/prisma";
import { requireAdminOrDashboardPermission } from "@/lib/dashboard/api-auth";
import { CATEGORY_ACTIVE_OR_UNSET, NOT_SOFT_DELETED } from "@/lib/campaign/soft-delete-filter";
import { HOME_POOL_SIZE, objectIdTime, type HomeListOption, type HomeListOptions } from "@/lib/minbar/home-layout";

/**
 * GET /api/home-layout/options  every item each homepage list can pick from,
 * in that list's dashboard order (the order "ترتيب لوحة التحكم" ranks by), with
 * the facts the other rankings use.
 *
 * The candidates are the ones the homepage itself reads (`/api/campaigns`,
 * `/api/categories`, `/api/posts`, same filters, same order, same pool size),
 * so the dashboard preview shows what will render. Titles are the base
 * (untranslated) text; the homepage shows each item in the visitor's language.
 */

const dateLabel = (d: Date) => d.toLocaleDateString("ar-EG-u-nu-latn", { year: "numeric", month: "short", day: "numeric" });

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const denied = requireAdminOrDashboardPermission(session, "siteContent");
    if (denied) return denied;

    const campaignWhere = { AND: [{ isActive: true }, NOT_SOFT_DELETED] };
    const campaignSelect = { id: true, title: true, images: true, currentAmount: true, targetAmount: true, priority: true, createdAt: true } as const;

    const [prioritised, recent, categories, posts] = await Promise.all([
      /* `sortBy=priority` on /api/campaigns: prioritised projects first, then the newest. */
      prisma.campaign.findMany({
        where: { ...campaignWhere, NOT: { priority: null } },
        orderBy: [{ priority: "asc" }, { createdAt: "desc" }],
        take: HOME_POOL_SIZE.projects,
        select: campaignSelect,
      }),
      prisma.campaign.findMany({
        where: { ...campaignWhere, priority: null },
        orderBy: { createdAt: "desc" },
        take: HOME_POOL_SIZE.projects,
        select: campaignSelect,
      }),
      prisma.category.findMany({
        where: CATEGORY_ACTIVE_OR_UNSET,
        orderBy: { order: "asc" },
        take: HOME_POOL_SIZE.categories,
        select: { id: true, name: true, image: true, _count: { select: { campaigns: { where: { isActive: true } } } } },
      }),
      prisma.post.findMany({
        orderBy: { createdAt: "desc" },
        take: HOME_POOL_SIZE.posts,
        select: { id: true, title: true, image: true, published: true, createdAt: true },
      }),
    ]);

    const projects = [...prioritised, ...recent].slice(0, HOME_POOL_SIZE.projects);

    const options: HomeListOptions = {
      projects: projects.map(
        (p): HomeListOption => ({
          id: p.id,
          title: p.title,
          subtitle: [
            p.priority != null ? `أولوية ${p.priority}` : "",
            p.targetAmount > 0 ? `${Math.round((p.currentAmount / p.targetAmount) * 100)}% من الهدف` : `${Math.round(p.currentAmount).toLocaleString("en")} مجموعة`,
          ]
            .filter(Boolean)
            .join(" · "),
          image: p.images?.[0] ?? null,
          createdAt: p.createdAt.getTime(),
          raised: p.currentAmount,
          progress: p.targetAmount > 0 ? p.currentAmount / p.targetAmount : undefined,
        }),
      ),
      categories: categories.map((c) => ({
        id: c.id,
        title: c.name,
        subtitle: `${c._count.campaigns} مشروع`,
        image: c.image,
        createdAt: objectIdTime(c.id) || undefined,
        projectCount: c._count.campaigns,
      })),
      posts: posts.map((p) => ({
        id: p.id,
        title: p.title || "(بلا عنوان)",
        subtitle: [dateLabel(p.createdAt), p.published ? "" : "مسودة"].filter(Boolean).join(" · "),
        image: p.image,
        createdAt: p.createdAt.getTime(),
      })),
    };

    return NextResponse.json({ options });
  } catch (e) {
    console.error("GET /api/home-layout/options:", e);
    return NextResponse.json({ error: "Failed to read the homepage items" }, { status: 500 });
  }
}
