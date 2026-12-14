import { isIP } from "node:net";
import { lookup } from "node:dns/promises";

/**
 * Guards for the server-side URL resolver. The only caller (the campaign video
 * embed) resolves Facebook share links, so only those hosts are fetched.
 */
export const RESOLVE_URL_ALLOWED_HOSTS: readonly string[] = [
  "facebook.com",
  "www.facebook.com",
  "m.facebook.com",
  "web.facebook.com",
];

export const RESOLVE_URL_MAX_HOPS = 3;

export function isAllowedResolveHost(hostname: string): boolean {
  return RESOLVE_URL_ALLOWED_HOSTS.includes(hostname.toLowerCase());
}

/** https only, no credentials, default port. Returns null for anything else. */
export function parseResolveTarget(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  if (url.port !== "") return null;
  if (!isAllowedResolveHost(url.hostname)) return null;
  return url;
}

function ipv4Octets(ip: string): number[] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n, i) => !/^\d{1,3}$/.test(parts[i]) || n > 255)) return null;
  return nums;
}

/** True for loopback, private, link-local, CGNAT, multicast, reserved and unspecified addresses. */
export function isPrivateOrReservedAddress(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) {
    const o = ipv4Octets(ip);
    if (!o) return true;
    const [a, b, c] = o;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64/10 CGNAT
    if (a === 169 && b === 254) return true; // link-local
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 192 && b === 0 && c === 0) return true; // IETF protocol assignments
    if (a === 192 && b === 0 && c === 2) return true; // TEST-NET-1
    if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
    if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
    if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
    if (a >= 224) return true; // multicast and reserved
    return false;
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === "::" || lower === "::1") return true;
    // IPv4-mapped (::ffff:a.b.c.d) is judged by its IPv4 part.
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateOrReservedAddress(mapped[1]);
    const first = lower.split(":")[0];
    const head = parseInt(first || "0", 16);
    if ((head & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
    if ((head & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((head & 0xff00) === 0xff00) return true; // ff00::/8 multicast
    if (lower.startsWith("2001:db8")) return true; // documentation
    return false;
  }
  return true; // not an IP at all: treat as unsafe
}

/**
 * Every address the hostname resolves to must be public. Literal IPs are
 * checked directly. Lookup failure counts as unsafe.
 */
export async function hostResolvesToPublicAddress(hostname: string): Promise<boolean> {
  if (isIP(hostname)) return !isPrivateOrReservedAddress(hostname);
  try {
    const addresses = await lookup(hostname, { all: true, verbatim: true });
    if (addresses.length === 0) return false;
    return addresses.every((a) => !isPrivateOrReservedAddress(a.address));
  } catch {
    return false;
  }
}
