import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { requireAdminOrDashboardPermission } from "@/lib/dashboard/api-auth";

export const dynamic = "force-dynamic";

/**
 * Minber al-Aqsa renders a draft of its own public page here. Yedicihan's public pages are its own design, so
 * there is no draft preview: the editor links to the published page instead (see PublicPagePreview).
 */
export async function POST() {
  const denied = requireAdminOrDashboardPermission(await getServerSession(authOptions), "campaigns");
  if (denied) return denied;
  return NextResponse.json({ error: "PREVIEW_NOT_AVAILABLE" }, { status: 501, headers: { "Cache-Control": "private, no-store" } });
}
