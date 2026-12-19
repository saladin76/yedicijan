import type { Prisma } from "@prisma/client";

/**
 * Public read helpers. Pure functions so the access rules can be unit-tested
 * without a database or a request.
 */

/**
 * Posts: anonymous callers only see published rows. Callers that pass the
 * permission check (`canSeeDrafts`) get the unfiltered query, so the dashboard
 * keeps its drafts list.
 */
export function postVisibilityWhere(
  where: Prisma.PostWhereInput | undefined,
  canSeeDrafts: boolean
): Prisma.PostWhereInput {
  if (canSeeDrafts) return where ?? {};
  return where ? { AND: [{ published: true }, where] } : { published: true };
}

export function isPostVisible(post: { published: boolean }, canSeeDrafts: boolean): boolean {
  return canSeeDrafts || post.published === true;
}

/**
 * Campaign comments: the commenter's email never leaves the server. `isOwn`
 * tells the viewer which comments are theirs (replaces the old client-side
 * email comparison). The internal userId is dropped for the same reason.
 */
export function toPublicComment<
  T extends { userId: string; user?: object | null },
>(comment: T, viewerUserId: string | null | undefined) {
  const { userId, user, ...rest } = comment;
  let publicUser: unknown = user ?? null;
  if (user && typeof user === "object") {
    const { email: _email, ...safe } = user as Record<string, unknown>;
    publicUser = safe;
  }
  return {
    ...rest,
    user: publicUser,
    isOwn: !!viewerUserId && userId === viewerUserId,
  };
}

/**
 * Donation tracking (browser Advanced Matching). Only the keys the public
 * tracking pixel needs. Phone (ph), date of birth (db) and external_id are
 * withheld from anonymous responses.
 */
export const PUBLIC_ADVANCED_MATCHING_KEYS = [
  "em",
  "fn",
  "ln",
  "ct",
  "st",
  "country",
  "ge",
] as const;

export function publicAdvancedMatching(
  values: Record<string, string>
): Record<string, string> | undefined {
  const out: Record<string, string> = {};
  for (const key of PUBLIC_ADVANCED_MATCHING_KEYS) {
    const value = values[key];
    if (value) out[key] = value;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
