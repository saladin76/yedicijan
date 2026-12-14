// GET /api/videos/admin?campaignId=...&type=ACHIEVEMENT
// Read-only list of a campaign's videos. The target schema has no video model, so this reads
// the campaign-level `videoUrl` and each locale's `videoUrl` on CampaignTranslation.
// `type` is accepted only as ACHIEVEMENT (the one the dashboard asks for); nothing is stored per type.

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { requireAdminOrDashboardPermission } from "@/lib/dashboard/api-auth";
import { prisma } from "@/lib/prisma";
import { whereByIdOrAnyLocaleSlug } from "@/lib/slug";

const querySchema = z.object({
  campaignId: z.string().trim().min(1).max(200),
  type: z.literal("ACHIEVEMENT").optional(),
});

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const denied = requireAdminOrDashboardPermission(session, "campaigns");
    if (denied) return denied;

    const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid query: campaignId is required and type must be ACHIEVEMENT" }, { status: 400 });
    }

    const campaign = await prisma.campaign.findFirst({
      where: whereByIdOrAnyLocaleSlug(parsed.data.campaignId),
      select: {
        id: true,
        title: true,
        isActive: true,
        videoUrl: true,
        translations: { select: { locale: true, title: true, videoUrl: true } },
      },
    });
    if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });

    const items: Array<{ id: string; title: string; isActive: boolean; url: string; sourceUpdateId: null }> = [];
    if (campaign.videoUrl?.trim()) {
      items.push({ id: `${campaign.id}:base`, title: campaign.title, isActive: campaign.isActive, url: campaign.videoUrl.trim(), sourceUpdateId: null });
    }
    for (const t of campaign.translations) {
      const url = t.videoUrl?.trim();
      // A locale video that repeats the campaign-level one is not a second video.
      if (!url || url === campaign.videoUrl?.trim()) continue;
      items.push({ id: `${campaign.id}:${t.locale}`, title: t.title || campaign.title, isActive: campaign.isActive, url, sourceUpdateId: null });
    }

    return NextResponse.json({ items });
  } catch (error) {
    console.error("Error fetching campaign videos:", error);
    return NextResponse.json({ error: "Failed to fetch videos" }, { status: 500 });
  }
}
