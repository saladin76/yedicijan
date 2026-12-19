import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { SUPPORTED_LOCALES } from "@/lib/locales";
import { searchPublicContent } from "@/lib/minbar/public-search";

export const runtime = "nodejs";

// Public, read-only. Only published posts and active campaigns are searched (see lib/minbar/public-search).
const querySchema = z.object({
  locale: z.enum(SUPPORTED_LOCALES).default("ar"),
  q: z.string().max(90).default(""),
});

export async function GET(request: NextRequest) {
  const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid search parameters" }, { status: 400 });
  }
  const { locale, q } = parsed.data;
  try {
    const items = await searchPublicContent(locale, q, 8);
    return NextResponse.json(
      { items },
      { headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=60" } },
    );
  } catch {
    return NextResponse.json({ error: "Search temporarily unavailable" }, { status: 503 });
  }
}
