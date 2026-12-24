// app/api/admin/ramadan-packages/[id]/route.ts
//
// Narrow, additive endpoint: edits only sharePriceUSD and/or isActive on one
// existing Ramadan-package Campaign row. Deliberately does NOT reuse the
// generic PUT /api/campaigns/[id] (a full-payload endpoint covering every
// campaign field) to avoid any risk of silently clobbering fields this page
// never shows, such as translations or categoryIds.

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/prisma";
import { authOptions } from "../../../auth/[...nextauth]/options";
import { requireAdminOrDashboardPermission } from "@/lib/dashboard/api-auth";
import { writeAuditLog, auditActorFromDashboardSession } from "@/lib/audit-log";
import { invalidatePublicCache } from "@/lib/server/swr-cache";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  const denied = requireAdminOrDashboardPermission(session, "campaigns");
  if (denied) return denied;

  const { id } = await params;
  const body = await request.json().catch(() => ({}));

  const data: { sharePriceUSD?: number; isActive?: boolean } = {};
  if (body.sharePriceUSD !== undefined) {
    const price = Number(body.sharePriceUSD);
    if (!Number.isFinite(price) || price < 0) {
      return NextResponse.json({ error: "sharePriceUSD must be a non-negative number" }, { status: 400 });
    }
    data.sharePriceUSD = price;
  }
  if (body.isActive !== undefined) {
    if (typeof body.isActive !== "boolean") {
      return NextResponse.json({ error: "isActive must be a boolean" }, { status: 400 });
    }
    data.isActive = body.isActive;
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  try {
    const existing = await prisma.campaign.findUnique({ where: { id }, select: { id: true, title: true } });
    if (!existing) {
      return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    }

    const updated = await prisma.campaign.update({
      where: { id },
      data,
      select: { id: true, sharePriceUSD: true, isActive: true },
    });

    invalidatePublicCache();

    const actor = auditActorFromDashboardSession(session!);
    await writeAuditLog({
      ...actor,
      action: "RAMADAN_PACKAGE_UPDATE",
      messageAr: `${actor.actorName ?? "مسؤول"} عدّل باقة رمضان "${existing.title}"`,
      entityType: "Campaign",
      entityId: id,
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("Error updating ramadan package:", error);
    return NextResponse.json({ error: "Failed to update package" }, { status: 500 });
  }
}
