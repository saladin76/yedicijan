/**
 * Registration evidence, independent of checkout activity or email verification.
 *
 * Ported from Minber al-Aqsa. Minber also tells a "GUEST" (a donor who only checked out) apart
 * using `User.registeredAt` / `User.verifiedAt`, which its guest checkout writes. Yedicihan has
 * neither field and its payment flow is not changed by this port, so membership here rests on the
 * evidence Yedicihan already stores: a password or a linked sign-in account. Everyone else is
 * "UNKNOWN".
 */
export type DonorAccountStatus = "MEMBER" | "GUEST" | "UNKNOWN";

export function donorAccountStatus(user: {
  password?: string | null;
  _count?: { accounts?: number };
}): DonorAccountStatus {
  if (user.password || (user._count?.accounts ?? 0) > 0) return "MEMBER";
  return "UNKNOWN";
}

/** Mongo nullable fields may be absent on imported rows. */
export function donorAccountWhere(status: DonorAccountStatus): import("@prisma/client").Prisma.UserWhereInput {
  if (status === "MEMBER") return { OR: [
    { AND: [{ password: { not: null } }, { password: { not: "" } }, { password: { isSet: true } }] },
    { accounts: { some: {} } },
  ] };
  // No guest evidence is stored here, so "GUEST" matches nobody.
  if (status === "GUEST") return { id: { in: [] } };
  return { AND: [{ OR: [{ password: null }, { password: "" }, { password: { isSet: false } }] }, { accounts: { none: {} } }] };
}
