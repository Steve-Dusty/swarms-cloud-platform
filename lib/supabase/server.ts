import {
  createServerClient,
  type CookieOptions,
} from '@supabase/ssr';
import { cookies } from 'next/headers';

type CookieToSet = { name: string; value: string; options: CookieOptions };

/**
 * Server-side Supabase client.
 *
 * Cookie writes are OFF by default, and that is load-bearing for staying
 * signed in. Supabase rotates the refresh token on every use and invalidates
 * the one before it. A single page load fans out to the middleware plus
 * several `/api/*` route handlers, and in a route handler `cookieStore.set`
 * succeeds — so once the access token has expired, every one of those clients
 * races to redeem the *same* refresh token. One wins; the rest get
 * "Invalid Refresh Token: Already Used", and auth-js responds by clearing the
 * session cookies. That race is why sessions did not survive a return visit.
 *
 * The middleware (`lib/supabase/middleware.ts`) is therefore the single
 * refresher for ordinary traffic. It writes the rotated token onto both the
 * outgoing response and `request.cookies`, so read-only clients further down
 * the same request already see the fresh token.
 *
 * Pass `{ writable: true }` only where establishing or ending a session is the
 * whole point: the sign-in/sign-up/sign-out actions and the OAuth callback.
 */
export async function createClient(options?: { writable?: boolean }) {
  const cookieStore = await cookies();
  const writable = options?.writable ?? false;

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: CookieToSet[]) {
          if (!writable) return;
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // Server Components cannot set cookies; the middleware handles refresh.
          }
        },
      },
    },
  );
}
