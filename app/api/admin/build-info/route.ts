import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { requireAdminOrDashboardPermission } from "@/lib/dashboard/api-auth";

export const dynamic = "force-dynamic";
/**
 * Which build is live (ported from Minber al-Aqsa). The version is embedded at build time
 * (next.config.ts `BUILD_SOURCE_SHA`); reading the checkout at request time could lie after a failed deploy.
 * Minber's `subscriptionChecks` marker is not reported: Yedicihan has no recurring donations.
 */
export async function GET() {
  const session = await getServerSession(authOptions);
  const denied = requireAdminOrDashboardPermission(session, "siteContent");
  if (denied) return denied;
  return NextResponse.json({ sourceSha: process.env.BUILD_SOURCE_SHA || null, contentChecks: "arabic-grounding-v1" }, { headers: { "Cache-Control": "private, no-store" } });
}
