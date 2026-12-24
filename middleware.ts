import createIntlMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest, type NextFetchEvent } from 'next/server';
import {
  ALLOWED_URL_CURRENCIES,
  normalizeCurrencyParamToCookie,
} from '@/lib/currency-link';
import { currencyForCountry } from '@/lib/geo/country-to-currency';
import { localeForCountry } from '@/lib/geo/country-to-locale';
import {
  currencyForLocale,
  localeFromPath,
  mayReplaceCurrency,
  CURRENCY_SOURCE_COOKIE,
  CURRENCY_CHOSEN,
  CURRENCY_AUTOMATIC,
} from '@/lib/currency-for-locale';
import { SUPPORTED_LOCALES, DEFAULT_LOCALE } from '@/lib/locales';

// Single source of truth (enabled/public locales) — see `lib/locales.ts`.
const LOCALES = SUPPORTED_LOCALES;
const LOCALE_IN_PATH_RE = new RegExp(`^/(${SUPPORTED_LOCALES.join('|')})(/|$)`);

const intl = createIntlMiddleware({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: 'always',
  // No `Link: …hreflang` response header. Each page already lists its language versions in the
  // HTML head (with each language's own slug), and the header repeated the URL-encoded Arabic
  // slug eight times: on a long project name it passed nginx's 4 KB header buffer and the page
  // answered 502 Bad Gateway (e.g. the water-tanker project in Yemen).
  alternateLinks: false,
});

const CURRENCY_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year

/** ISO country code from edge-injected headers (Vercel / Cloudflare). */
function countryFromHeaders(req: NextRequest): string | null {
  const vercel = req.headers.get('x-vercel-ip-country')?.trim().toUpperCase();
  if (vercel && /^[A-Z]{2}$/.test(vercel) && vercel !== 'XX') return vercel;
  const cf = req.headers.get('cf-ipcountry')?.trim().toUpperCase();
  if (cf && /^[A-Z]{2}$/.test(cf) && cf !== 'XX') return cf;
  return null;
}

function safeDecode(pathname: string): string {
  try {
    return decodeURI(pathname).normalize('NFC');
  } catch {
    return pathname;
  }
}

/**
 * The site answers on both yedicihan.org and www.yedicihan.org, while canonical links name one
 * of them (NEXT_PUBLIC_SITE_URL), so search engines see two copies of every page. Pages on the
 * other host move permanently to the canonical one — but only when the sign-in host
 * (NEXTAUTH_URL) is the same, so a session cookie is never left behind on the old host.
 * API, auth and callback routes are outside this middleware's matcher and are never moved.
 */
function canonicalHostRedirect(req: NextRequest): NextResponse | null {
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  const auth = process.env.NEXTAUTH_URL;
  if (!site || !auth) return null;
  let target: URL;
  try {
    target = new URL(site);
    if (new URL(auth).host !== target.host) return null;
  } catch {
    return null;
  }
  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').split(',')[0].trim().toLowerCase();
  if (!host || host === target.host) return null;
  // Only the www / apex twin of the canonical host; anything else (localhost, an IP) is left alone.
  if (host.replace(/^www\./, '') !== target.host.replace(/^www\./, '')) return null;
  const url = new URL(req.nextUrl.pathname + req.nextUrl.search, target.origin);
  return NextResponse.redirect(url, 308);
}

/**
 * Site access rules (IP / country, administered on /dashboard/security; ported from Minber al-Aqsa,
 * owner 2026-12-01). Loaded lazily and fail-open: no rules, a module or database problem, or a slow
 * read lets the request through unchanged. Payment callbacks, cron and webhooks never get here (see
 * the matcher below and `isAccessCheckSkippedPath`).
 */
async function siteAccessDenied(req: NextRequest, event: NextFetchEvent): Promise<NextResponse | null> {
  return import('@/lib/site-security/request')
    .then((m) => m.checkSiteAccess(req, event))
    .catch(() => null);
}

// Runs before SSR so the page renders with `currency` already in cookies —
// otherwise scripts/pixels would fire with the default (USD) before the
// client-side `?currency=` sync catches up.
export default function middleware(req: NextRequest, event: NextFetchEvent) {
  return siteAccessDenied(req, event).then((denied) => {
    if (denied) return denied;
    // Public APIs are matched only for the access check above; they pass through untouched.
    if (/^\/api(?:\/|$)/.test(req.nextUrl.pathname)) return NextResponse.next();
    return localizedResponse(req);
  });
}

function localizedResponse(req: NextRequest) {
  const pathname = req.nextUrl.pathname;

  const hostRedirect = canonicalHostRedirect(req);
  if (hostRedirect) return hostRedirect;

  // Locale-less URL (e.g. a share link generated with auto-locale): pick a
  // locale from the visitor's country and redirect. URLs that already include
  // a locale prefix are left alone so explicit choices are never overridden.
  if (!LOCALE_IN_PATH_RE.test(pathname)) {
    const country = countryFromHeaders(req);
    const locale = localeForCountry(country) ?? DEFAULT_LOCALE;
    const url = req.nextUrl.clone();
    url.pathname = pathname === '/' ? `/${locale}` : `/${locale}${pathname}`;
    // The redirect target re-enters this middleware and picks up the currency
    // cookie there, so we don't need to set it on the 307 response.
    return NextResponse.redirect(url);
  }

  const currencyParam = req.nextUrl.searchParams.get('currency');
  let normalized: string | null = null;
  if (currencyParam) {
    const upper = currencyParam.toUpperCase();
    if (ALLOWED_URL_CURRENCIES.has(upper)) {
      normalized = normalizeCurrencyParamToCookie(upper);
      // Update the request cookies so anything that reads cookies() during SSR
      // (e.g. server-side currency helpers) sees the new value immediately.
      req.cookies.set('currency', normalized);
    }
  }

  // The language decides the currency where it has one of its own — someone reading
  // in Turkish gives in lira, wherever they are — and the country decides for every
  // other language.
  let currencySource: string | null = currencyParam ? CURRENCY_CHOSEN : null;
  if (!normalized) {
    const existing = req.cookies.get('currency')?.value;
    const localeCurrency = currencyForLocale(localeFromPath(pathname, SUPPORTED_LOCALES));
    if (!existing) {
      // First visit: fill one in, and record that nobody chose it.
      const picked = localeCurrency ?? currencyForCountry(countryFromHeaders(req));
      if (picked) {
        normalized = picked;
        currencySource = CURRENCY_AUTOMATIC;
      }
    } else if (
      localeCurrency &&
      existing !== localeCurrency &&
      mayReplaceCurrency(req.cookies.get(CURRENCY_SOURCE_COOKIE)?.value)
    ) {
      // A currency that was filled in elsewhere — a visit in another language, or
      // before this cookie existed — gives way to the one this language implies.
      // A currency the visitor picked is left alone.
      normalized = localeCurrency;
      currencySource = CURRENCY_AUTOMATIC;
    }
    if (normalized) req.cookies.set('currency', normalized);
  }

  const response = intl(req) ?? NextResponse.next();

  // next-intl answers an already-prefixed path with a rewrite to that same path,
  // built on `req.url`. Behind the nginx proxy that absolute URL can come out on a
  // different origin than the one Next compares it against (e.g. https vs http),
  // and Next then treats it as an external rewrite and proxies the request to
  // `https://localhost:3000` — which speaks plain HTTP, so it fails with EPROTO.
  // A rewrite that doesn't change the path does nothing, so pass the request
  // through instead. The locale request headers next-intl set are kept.
  // Paths are compared decoded: next-intl decodes the pathname and re-encodes it
  // when building the rewrite, so a non-ASCII slug (every Arabic campaign URL) can
  // come back with different percent-encoding than the request carried.
  const rewrite = response.headers.get('x-middleware-rewrite');
  if (rewrite) {
    const target = new URL(rewrite);
    if (
      safeDecode(target.pathname) === safeDecode(req.nextUrl.pathname) &&
      target.search === req.nextUrl.search
    ) {
      response.headers.delete('x-middleware-rewrite');
      response.headers.set('x-middleware-next', '1');
    }
  }

  if (normalized) {
    response.cookies.set('currency', normalized, {
      maxAge: CURRENCY_COOKIE_MAX_AGE,
      path: '/',
      sameSite: 'lax',
    });
    // Written beside it so a later visit can tell a currency the visitor chose
    // from one that was filled in for them.
    if (currencySource) {
      response.cookies.set(CURRENCY_SOURCE_COOKIE, currencySource, {
        maxAge: CURRENCY_COOKIE_MAX_AGE,
        path: '/',
        sameSite: 'lax',
      });
    }
  }

  return response;
}

export const config = {
  // Node.js runtime: the access rules are read from the database (as Minber al-Aqsa's proxy does).
  runtime: 'nodejs',
  matcher: [
    // Catch every public path so locale-less share links also reach the middleware
    // and can be redirected. Excludes: API/Next internals/Vercel internals,
    // the standalone dashboard + auth routes (not localized), and any file with
    // an extension (favicon, images, sitemap.xml, etc.).
    '/((?!api|_next|_vercel|dashboard|auth|.*\\..*).*)',
    // Public APIs, for the access check only. Never matched (the middleware does not run at all):
    // the Albaraka and PayFor payment routes, cron jobs, webhooks, sign-in, admin and dashboard
    // APIs, uploads and template media (large bodies), Telegram and the site-status poll.
    '/api/((?!albaraka|payfor|cron|webhooks|auth|admin|dashboard|upload|templates|telegram|site-status).*)',
  ],
};
