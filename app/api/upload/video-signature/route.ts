// POST /api/upload/video-signature - signs a direct browser upload of a campaign video to Cloudinary.
// Returns only what the browser needs to post the file. The API secret is never returned.

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { requireAdminOrDashboardPermission } from "@/lib/dashboard/api-auth";
import cloudinary from "@/lib/cloudinary";
import { buildVideoSignatureResponse, readCloudinaryUploadConfig } from "@/lib/uploads/video-signature";

export async function POST() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const denied = requireAdminOrDashboardPermission(session, "campaigns");
    if (denied) return denied;

    const config = readCloudinaryUploadConfig(process.env);
    if (!config) {
      return NextResponse.json(
        { error: "Video upload is not configured on the server (Cloudinary credentials are missing)." },
        { status: 501 },
      );
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const response = buildVideoSignatureResponse(config, timestamp, (params) =>
      cloudinary.utils.api_sign_request(params, config.apiSecret),
    );
    return NextResponse.json(response);
  } catch (error) {
    console.error("Error creating video upload signature:", error);
    return NextResponse.json({ error: "Failed to create upload signature" }, { status: 500 });
  }
}
