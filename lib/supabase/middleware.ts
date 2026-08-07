import {
  createServerClient,
  type CookieOptions,
} from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

type CookieToSet = { name: string; value: string; options: CookieOptions };

// Every cloud page requires a session; only auth, legal, and pricing are
// public. Pricing is deliberately open — someone evaluating the platform has
// to be able to see what it costs before creating an account.
const PUBLIC_PATH_PREFIXES = [
  '/login',
  '/signup',
  '/auth',
  '/terms',
  '/privacy',
  '/pricing',
];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATH_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

// Social and search crawlers must see each page's own metadata (title,
// description, OG image) rather than being bounced to /login — otherwise
// every shared link unfurls as the login card. Letting them through is safe:
// pages are client-rendered shells and all account data is fetched
// client-side behind auth.
const CRAWLER_UA_RE =
  /bot|crawler|spider|crawling|facebookexternalhit|twitterbot|slackbot|slack-imgproxy|linkedinbot|discordbot|whatsapp|telegrambot|pinterest|embedly|quora link preview|redditbot|applebot|googlebot|bingbot|duckduckbot|baiduspider|yandex|vkshare|snapchat|skypeuripreview/i;

function isCrawler(userAgent: string | null): boolean {
  return !!userAgent && CRAWLER_UA_RE.test(userAgent);
}

export async function updateSession(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return NextResponse.next({ request });
  }

  const { pathname, search } = request.nextUrl;
  const isApi = pathname.startsWith('/api');
  const isPublic = isPublicPath(pathname);

  let response = NextResponse.next({ request });

  try {
    const supabase = createServerClient(url, anonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: CookieToSet[]) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    });

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (
      !user &&
      !isApi &&
      !isPublic &&
      !isCrawler(request.headers.get('user-agent'))
    ) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/login';
      loginUrl.search = '';
      if (pathname !== '/') {
        loginUrl.searchParams.set('next', `${pathname}${search}`);
      }
      const redirectResponse = NextResponse.redirect(loginUrl);
      // Carry over anything the auth client wrote while checking the session.
      // A fresh `NextResponse.redirect` starts with no cookies, so returning
      // one directly would discard a token Supabase had already rotated —
      // leaving the browser holding a refresh token the server has retired,
      // which breaks the session permanently rather than for one request.
      response.cookies.getAll().forEach((cookie) => {
        redirectResponse.cookies.set(cookie);
      });
      return redirectResponse;
    }
  } catch {
    // Auth check failed; let the request through.
  }

  return response;
}
