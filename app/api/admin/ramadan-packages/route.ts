// app/api/admin/ramadan-packages/route.ts
//
// Read-only listing for the dashboard's "باقات رمضان" page: the settings
// category (its isActive is the public page's on/off switch) plus the 8
// region categories, each with its item campaigns (id, title, price,
// isActive) so the admin can see and edit everything from one screen.
//
// No new tables: this only reads existing Category / Campaign rows created
// by scripts/seed-ramadan-packages.ts. Editing a single campaign's price or
// active flag goes through PATCH /api/admin/ramadan-packages/[id]; the
// settings category's on/off switch reuses the existing
// PATCH /api/categories/[id] endpoint.

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/prisma";
import { authOptions } from "../../auth/[...nextauth]/options";
import { requireAdminOrDashboardPermission } from "@/lib/dashboard/api-auth";
import { SETTINGS_CATEGORY_NAME, REGION_CATEGORY_PREFIX } from "@/lib/ramadan/constants";

export async function GET() {
  const session = await getServerSession(authOptions);
  const denied = requireAdminOrDashboardPermission(session, "campaigns");
  if (denied) return denied;

  try {
    const settings = await prisma.category.findUnique({
      where: { name: SETTINGS_CATEGORY_NAME },
      select: { id: true, isActive: true },
    });

    const regionCategories = await prisma.category.findMany({
      where: { name: { startsWith: REGION_CATEGORY_PREFIX, not: SETTINGS_CATEGORY_NAME } },
      select: {
        id: true,
        name: true,
        order: true,
        campaigns: {
          select: { id: true, title: true, sharePriceUSD: true, isActive: true, currentAmount: true },
        },
      },
      orderBy: { order: "asc" },
    });

    return NextResponse.json({
      settings: settings ? { id: settings.id, isActive: !!settings.isActive } : null,
      regions: regionCategories.map((c) => ({
        id: c.id,
        name: c.name.replace(REGION_CATEGORY_PREFIX, ""),
        items: c.campaigns
          .slice()
          .sort((a, b) => a.title.localeCompare(b.title, "ar"))
          .map((camp) => ({
            id: camp.id,
            title: camp.title,
            sharePriceUSD: camp.sharePriceUSD,
            isActive: camp.isActive,
            currentAmount: camp.currentAmount,
          })),
      })),
    });
  } catch (error) {
    console.error("Error loading ramadan packages:", error);
    return NextResponse.json({ error: "Failed to load packages" }, { status: 500 });
  }
}
