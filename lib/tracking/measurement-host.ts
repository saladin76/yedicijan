/**
 * Which hosts a session recorder may run on (ported from Minber al-Aqsa's engagement policy).
 *
 * A preview build, a staging host or a developer's machine must never feed the production
 * recording project: those sessions are not donors, and the recordings would mix test data with
 * real visitors. Production, on the site's own hostname, is the only place it belongs.
 */
export function isMeasurementHost(
  hostname: string,
  environment = process.env.NODE_ENV,
  allowedHosts = process.env.NEXT_PUBLIC_CLARITY_ALLOWED_HOSTS,
): boolean {
  if (environment !== "production") return false;
  const hosts = allowedHosts?.trim()
    ? allowedHosts.split(",").map((host) => host.trim().toLowerCase())
    : ["yedicihan.org", "www.yedicihan.org"];
  const current = hostname.toLowerCase().replace(/\.$/, "");
  return hosts.some((host) => /^[a-z0-9.-]+$/.test(host) && host === current);
}
