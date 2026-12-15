import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { Prisma } from "@prisma/client";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { prisma } from "@/lib/prisma";
import { requireAnyDashboardPermission } from "@/lib/dashboard/any-permission";
import { writeAuditLog, auditActorFromDashboardSession } from "@/lib/audit-log";
import { serializePixel, type PixelRow } from "@/lib/tracking/tracking-pixel-admin";
import {
  EXTRA_PIXEL_PLATFORM_LABELS,
  validateExtraPixelBody,
  type ExtraPixelPlatform,
} from "@/lib/tracking/extra-pixel-rules";

// GET  /api/admin/tracking/pixels  — list every additional pixel
// POST /api/admin/tracking/pixels  — add one (no limit on how many)

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const denied = requireAnyDashboardPermission(session, ["platformConnections", "pixels"]);
    if (denied) return denied;

    const rows = await prisma.trackingPixel.findMany({ orderBy: { createdAt: "asc" } });
    return NextResponse.json({ pixels: rows.map(serializePixel) });
  } catch (e) {
    console.error("Error listing additional tracking pixels:", e);
    return NextResponse.json({ error: "Failed to list tracking pixels" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const denied = requireAnyDashboardPermission(session, ["platformConnectionsManage", "pixels"]);
    if (denied) return denied;

    const body = await request.json().catch(() => null);
    if (!isPlainObject(body)) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });

    const result = validateExtraPixelBody(body, { mode: "create" });
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

    const actor = auditActorFromDashboardSession(session!);
    const { platform, name, pixelId, enabled } = result.value as {
      platform: ExtraPixelPlatform;
      name: string;
      pixelId: string;
      enabled: boolean;
    };

    let created: PixelRow;
    try {
      created = await prisma.trackingPixel.create({
        data: { platform, name, pixelId, enabled, createdBy: actor.actorId, updatedBy: actor.actorId },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return NextResponse.json({ error: "DUPLICATE_PIXEL" }, { status: 409 });
      }
      throw error;
    }

    await writeAuditLog({
      ...actor,
      stream: "TEAM",
      action: "TRACKING_PIXEL_CREATED",
      messageAr: `${actor.actorName ?? "مسؤول"} أضاف بكسل ${EXTRA_PIXEL_PLATFORM_LABELS[platform]} باسم «${name}»`,
      entityType: "TrackingPixel",
      entityId: created.id,
      metadata: { platform, name, pixelId, enabled },
    });

    return NextResponse.json({ pixel: serializePixel(created) }, { status: 201 });
  } catch (e) {
    console.error("Error creating additional tracking pixel:", e);
    return NextResponse.json({ error: "Failed to create tracking pixel" }, { status: 500 });
  }
}
