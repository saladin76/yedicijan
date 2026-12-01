import { BlockList, isIP } from "node:net";

/*
 * Site access policy ported from Minber al-Aqsa: client-IP helpers (also used by the donation
 * guard) and the IP/country access rules administered on /dashboard/security (owner, 2026-12-01).
 */
export type AccessRule = {
  id: string;
  kind: "IP" | "COUNTRY";
  value: string;
  action: "BLOCK" | "ALLOW";
  reason: string;
  enabled: boolean;
  expiresAt?: string | null;
  updatedAt: string;
};
export function canonicalNetwork(raw: string): string | null {
  const parts = raw.trim().split("/");
  if (parts.length > 2) return null;
  let address = parts[0].replace(/^::ffff:(?=\d+\.)/i, "");
  const family = isIP(address);
  if (address.includes("%") || !family) return null;
  if (family === 6)
    address = new URL(`http://[${address}]/`).hostname.slice(1, -1);
  if (parts.length === 1) return address;
  if (!/^\d+$/.test(parts[1])) return null;
  const prefix = Number(parts[1]);
  if (prefix < 0 || prefix > (family === 4 ? 32 : 128)) return null;
  return address + "/" + prefix;
}
export function securityClientIp(headers: Pick<Headers, "get">): string | null {
  // The VPS nginx overwrites X-Real-IP. Never prioritize a caller-supplied CF header.
  const real = canonicalNetwork(headers.get("x-real-ip") || "");
  if (real && isIP(real)) return real;
  if (process.env.VERCEL) {
    const forwarded = canonicalNetwork(
      headers.get("x-vercel-forwarded-for")?.split(",").at(-1)?.trim() || "",
    );
    if (forwarded && isIP(forwarded)) return forwarded;
  }
  return null;
}

export function matchesNetwork(ip: string, network: string) {
  const canonical = canonicalNetwork(network),
    address = canonicalNetwork(ip);
  if (!canonical || !address || address.includes("/")) return false;
  const [base, prefix] = canonical.split("/"),
    family = isIP(base) === 6 ? "ipv6" : "ipv4";
  try {
    const list = new BlockList();
    if (prefix === undefined) list.addAddress(base, family);
    else list.addSubnet(base, Number(prefix), family);
    return list.check(address, isIP(address) === 6 ? "ipv6" : "ipv4");
  } catch {
    return false;
  }
}
export function accessDecision(
  rules: AccessRule[],
  ip: string | null,
  country: string | null,
  now = Date.now(),
) {
  const active = rules.filter(
    (rule) =>
      rule.enabled &&
      (!rule.expiresAt || new Date(rule.expiresAt).getTime() > now),
  );
  const matched = active.filter((rule) =>
    rule.kind === "IP"
      ? Boolean(ip && matchesNetwork(ip, rule.value))
      : Boolean(country && country === rule.value),
  );
  // Explicit IP rules take precedence over country-wide rules. Within the
  // same scope an allow exception wins over a broader blocked network.
  const scoped = matched.some((rule) => rule.kind === "IP")
    ? matched.filter((rule) => rule.kind === "IP")
    : matched;
  const allow = scoped.find((rule) => rule.action === "ALLOW");
  if (allow) return { blocked: false, ruleId: allow.id };
  const block = scoped.find((rule) => rule.action === "BLOCK");
  return { blocked: Boolean(block), ruleId: block?.id || null };
}

/**
 * Paths the IP/country access check never looks at (no rule read, no geolocation, no logging):
 * every recovery path an emergency closure keeps open, plus — whole prefixes — the Albaraka and
 * PayFor payment routes, cron jobs and webhooks, so the check can never block or slow a payment
 * callback or a machine call. The middleware matcher excludes the same prefixes as well.
 */
export function isAccessCheckSkippedPath(path: string) {
  return (
    isSecurityExemptPath(path) ||
    /^\/api\/(?:albaraka|payfor|cron|webhooks)(?:\/|$)/.test(path) ||
    /^\/_next(?:\/|$)/.test(path)
  );
}

/**
 * Paths an emergency closure must never block: the dashboard and sign-in, admin,
 * cron and webhook APIs, and the bank callbacks that finish a payment already
 * started (Yedicihan's gateways: Albaraka and PayFor).
 */
export function isSecurityExemptPath(path: string) {
  return (
    /^\/(?:[a-z]{2}\/)?(?:dashboard|auth)(?:\/|$)/.test(path) ||
    /^\/api\/(?:admin|auth|webhooks|cron)(?:\/|$)/.test(path) ||
    /^\/api\/(?:albaraka\/3d\/callback|payfor\/3dpay\/(?:ok|fail)|telegram\/webhook)(?:\/|$)/.test(path)
  );
}
