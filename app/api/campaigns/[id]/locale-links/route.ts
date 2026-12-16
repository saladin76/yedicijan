// GET /api/campaigns/[id]/locale-links - per-locale public links for the campaign editor.
// Read-only: slugs are saved through PUT /api/campaigns/[id], which validates them.

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { requireAdminOrDashboardPermission } from "@/lib/dashboard/api-auth";
import { prisma } from "@/lib/prisma";
import { whereByIdOrAnyLocaleSlug } from "@/lib/slug";
import { SUPPORTED_LOCALES } from "@/lib/locales";
import { buildLocaleLinks } from "@/lib/campaigns/locale-link-rules";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const denied = requireAdminOrDashboardPermission(session, "campaigns");
    if (denied) return denied;

    const { id: idOrSlug } = await params;
    const campaign = await prisma.campaign.findFirst({
      where: whereByIdOrAnyLocaleSlug(idOrSlug),
      select: { id: true, slug: true },
    });
    if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });

    const translations = await prisma.campaignTranslation.findMany({
      where: { campaignId: campaign.id },
      select: { locale: true, slug: true },
    });

    const links = buildLocaleLinks(campaign.slug, translations, SUPPORTED_LOCALES);
    return NextResponse.json({ links });
  } catch (error) {
    console.error("Error fetching campaign locale links:", error);
    return NextResponse.json({ error: "Failed to fetch locale links" }, { status: 500 });
  }
}
