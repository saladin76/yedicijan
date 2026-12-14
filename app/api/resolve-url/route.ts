import { NextResponse } from 'next/server';
import {
  RESOLVE_URL_MAX_HOPS,
  hostResolvesToPublicAddress,
  parseResolveTarget,
} from '@/lib/access/resolve-url-guard';

/**
 * Follows a short share link (Facebook /share/...) to its final URL.
 *
 * Only https URLs on the allowlisted hosts are requested. Redirects are
 * followed by hand, one hop at a time, and each hop is checked against the
 * allowlist and against private/loopback/link-local addresses after DNS
 * resolution. Anything that fails a check returns the input unchanged, the
 * same fallback the route already used for network errors.
 */
async function resolveSafely(raw: string): Promise<string> {
  let target = parseResolveTarget(raw);
  if (!target) return raw;

  for (let hop = 0; hop <= RESOLVE_URL_MAX_HOPS; hop++) {
    if (!(await hostResolvesToPublicAddress(target.hostname))) return raw;

    const res = await fetch(target, {
      method: 'HEAD',
      redirect: 'manual',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)',
      },
      signal: AbortSignal.timeout(5000),
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) return target.toString();
      const next = parseResolveTarget(new URL(location, target).toString());
      if (!next) return raw;
      target = next;
      continue;
    }
    return target.toString();
  }
  return raw; // too many redirects
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const url = searchParams.get('url');
  if (!url) return NextResponse.json({ error: 'missing url' }, { status: 400 });

  try {
    const resolved = await resolveSafely(url);
    return NextResponse.json({ resolved });
  } catch {
    return NextResponse.json({ resolved: url });
  }
}
