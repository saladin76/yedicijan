import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { Prisma } from "@prisma/client";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { prisma } from "@/lib/prisma";
import { requireAnyDashboardPermission } from "@/lib/dashboard/any-permission";
import { writeAuditLog, auditActorFromDashboardSession } from "@/lib/audit-log";
import { serializePixel } from "@/lib/tracking/tracking-pixel-admin";
import {
  EXTRA_PIXEL_PLATFORM_LABELS,
  isExtraPixelPlatform,
  validateExtraPixelBody,
} from "@/lib/tracking/extra-pixel-rules";

// PATCH  /api/admin/tracking/pixels/[id] — change name, public id or enabled flag (platform is fixed)
// DELETE /api/admin/tracking/pixels/[id] — remove the pixel; the audit log keeps its last values

const OBJECT_ID = /^[a-f0-9]{24}$/i;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function PATCH(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await getServerSession(authOptions);
    const denied = requireAnyDashboardPermission(session, ["platformConnectionsManage", "pixels"]);
    if (denied) return denied;

    const { id } = await ctx.params;
    if (!OBJECT_ID.test(id)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

    const body = await request.json().catch(() => null);
    if (!isPlainObject(body)) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });

    const existing = await prisma.trackingPixel.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    if (!isExtraPixelPlatform(existing.platform)) {
      return NextResponse.json({ error: "INVALID_PLATFORM" }, { status: 409 });
    }

    const result = validateExtraPixelBody(body, { mode: "update", currentPlatform: existing.platform });
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

    const actor = auditActorFromDashboardSession(session!);
    let updated;
    try {
      updated = await prisma.trackingPixel.update({
        where: { id },
        data: { ...result.value, updatedBy: actor.actorId },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return NextResponse.json({ error: "DUPLICATE_PIXEL" }, { status: 409 });
      }
      throw error;
    }

    const platformLabel = EXTRA_PIXEL_PLATFORM_LABELS[existing.platform];
    await writeAuditLog({
      ...actor,
      stream: "TEAM",
      action: "TRACKING_PIXEL_UPDATED",
      messageAr: `${actor.actorName ?? "مسؤول"} عدّل بكسل ${platformLabel} «${updated.name}»`,
      entityType: "TrackingPixel",
      entityId: id,
      metadata: {
        platform: existing.platform,
        before: { name: existing.name, pixelId: existing.pixelId, enabled: existing.enabled },
        after: { name: updated.name, pixelId: updated.pixelId, enabled: updated.enabled },
      },
    });

    return NextResponse.json({ pixel: serializePixel(updated) });
  } catch (e) {
    console.error("Error updating additional tracking pixel:", e);
    return NextResponse.json({ error: "Failed to update tracking pixel" }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await getServerSession(authOptions);
    const denied = requireAnyDashboardPermission(session, ["platformConnectionsManage", "pixels"]);
    if (denied) return denied;

    const { id } = await ctx.params;
    if (!OBJECT_ID.test(id)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

    const existing = await prisma.trackingPixel.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

    await prisma.trackingPixel.delete({ where: { id } });

    const actor = auditActorFromDashboardSession(session!);
    const platformLabel = isExtraPixelPlatform(existing.platform)
      ? EXTRA_PIXEL_PLATFORM_LABELS[existing.platform]
      : existing.platform;
    await writeAuditLog({
      ...actor,
      stream: "TEAM",
      action: "TRACKING_PIXEL_DELETED",
      messageAr: `${actor.actorName ?? "مسؤول"} حذف بكسل ${platformLabel} «${existing.name}»`,
      entityType: "TrackingPixel",
      entityId: id,
      metadata: { platform: existing.platform, name: existing.name, pixelId: existing.pixelId, enabled: existing.enabled },
    });

    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("Error deleting additional tracking pixel:", e);
    return NextResponse.json({ error: "Failed to delete tracking pixel" }, { status: 500 });
  }
}
