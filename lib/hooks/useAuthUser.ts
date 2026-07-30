'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

/**
 * Whether there is a session in this browser, for UI decisions only — showing
 * "Sign in" instead of the account menu on public pages like /pricing.
 *
 * Reads the session from the cookie rather than calling `getUser()`, so it
 * costs no network round trip on every page load. That makes it unsuitable for
 * anything security-bearing: the middleware and the API routes still verify
 * the user against Supabase before serving anything.
 *
 * `null` means "not determined yet" — callers should treat it as neutral and
 * avoid rendering a signed-out state until it resolves, so a signed-in user
 * never sees a "Sign in" flash.
 */
export function useAuthUser(): { isAuthenticated: boolean | null } {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) setIsAuthenticated(Boolean(data.session));
      })
      .catch(() => {
        if (active) setIsAuthenticated(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setIsAuthenticated(Boolean(session));
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  return { isAuthenticated };
}
