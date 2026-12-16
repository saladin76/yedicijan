import { NextResponse } from "next/server";
import type { Session } from "next-auth";
import {
  type DashboardPermissionKey,
  sessionHasDashboardPermission,
  userHasDashboardPermission,
} from "./permissions";

type UserLike = Parameters<typeof userHasDashboardPermission>[0];

/**
 * Section keys whose editors upload or remove images through /api/upload
 * (campaigns, categories, blog, slides, waqf, donations, site content, ticker).
 * A signed-in visitor with none of these is not a content editor.
 */
export const MEDIA_EDITOR_PERMISSION_KEYS: readonly DashboardPermissionKey[] = [
  "campaigns",
  "categories",
  "blog",
  "slides",
  "waqf",
  "revenue",
  "siteContent",
  "ticker",
];

/** True when the user holds at least one of the keys (ADMIN always does). */
export function userHasAnyDashboardPermission(
  user: UserLike | undefined,
  keys: readonly DashboardPermissionKey[]
): boolean {
  return keys.some((key) => userHasDashboardPermission(user, key));
}

/**
 * OR-semantics gate: allowed when the session holds ANY of the keys.
 * Returns null when allowed, otherwise 401 (no session) or 403.
 */
export function requireAnyDashboardPermission(
  session: Session | null,
  keys: readonly DashboardPermissionKey[]
): NextResponse | null {
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (keys.some((key) => sessionHasDashboardPermission(session, key))) {
    return null;
  }
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}
