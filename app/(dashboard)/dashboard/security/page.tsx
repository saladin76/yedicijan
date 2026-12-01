import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { redirect } from "next/navigation";
import { SiteSecurityManager, EmergencySwitch } from "./ClientOnly";
export const dynamic = "force-dynamic";
/**
 * Admin only. The emergency switch, and Minber al-Aqsa's IP/country access rules with the access log
 * (owner, 2026-12-01). Minber's donor gateway overrides are not ported (payment routing rule).
 */
export default async function SecurityPage() {
  const session = await getServerSession(authOptions);
  if (session?.user?.role !== "ADMIN") redirect("/dashboard");
  return (
    <>
      <EmergencySwitch />
      <SiteSecurityManager />
    </>
  );
}
