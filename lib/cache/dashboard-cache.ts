'use client';

import { createClient } from '@/lib/supabase/client';

/**
 * Persistent stale-while-revalidate cache for the dashboard's per-user API
 * payloads, so a page refresh paints from the last known data instantly
 * instead of re-fetching everything and flashing skeletons.
 *
 * Why not the browser HTTP cache: `apiFetch` deliberately sends
 * `cache: 'no-store'` because an HTTP-cached response would be replayed to
 * whoever signs in next on the same browser. This cache avoids that leak by
 * stamping every entry with the user id that wrote it — an entry from any
 * other account is ignored and deleted on read — and by being wiped on
 * sign-out via `clearUserScopedStorage`.
 */

const VERSION = 1;
export const DASHBOARD_CACHE_PREFIX = 'dashboard-cache:';

/** Entries older than this are dropped no matter what. */
const MAX_ENTRY_AGE_MS = 24 * 60 * 60 * 1000;

interface Entry<T> {
  v: number;
  uid: string;
  fetchedAt: number;
  data: T;
}

export interface CachedPayload<T> {
  data: T;
  fetchedAt: number;
}

// Memoized for the page lifetime; a sign-in/sign-out navigates or reloads.
let uidPromise: Promise<string | null> | null = null;
function currentUid(): Promise<string | null> {
  if (!uidPromise) {
    uidPromise = (async () => {
      try {
        const supabase = createClient();
        // Reads the locally stored session; no network round trip.
        const {
          data: { session },
        } = await supabase.auth.getSession();
        return session?.user?.id ?? null;
      } catch {
        return null;
      }
    })();
  }
  return uidPromise;
}

export async function readDashboardCache<T>(
  name: string,
): Promise<CachedPayload<T> | null> {
  if (typeof window === 'undefined') return null;
  const uid = await currentUid();
  if (!uid) return null;
  const key = DASHBOARD_CACHE_PREFIX + name;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const entry = JSON.parse(raw) as Entry<T>;
    if (
      entry.v !== VERSION ||
      entry.uid !== uid ||
      Date.now() - entry.fetchedAt > MAX_ENTRY_AGE_MS
    ) {
      window.localStorage.removeItem(key);
      return null;
    }
    return { data: entry.data, fetchedAt: entry.fetchedAt };
  } catch {
    return null;
  }
}

export async function writeDashboardCache<T>(
  name: string,
  data: T,
): Promise<void> {
  if (typeof window === 'undefined') return;
  const uid = await currentUid();
  if (!uid) return;
  const key = DASHBOARD_CACHE_PREFIX + name;
  const serialized = JSON.stringify({
    v: VERSION,
    uid,
    fetchedAt: Date.now(),
    data,
  } satisfies Entry<T>);
  try {
    window.localStorage.setItem(key, serialized);
  } catch {
    // Quota exceeded or storage unavailable. Drop our own entries and retry
    // once; beyond that give up silently — this cache is an optimization.
    try {
      clearDashboardCache();
      window.localStorage.setItem(key, serialized);
    } catch {
      // not fatal
    }
  }
}

export function clearDashboardCache(): void {
  if (typeof window === 'undefined') return;
  try {
    const doomed: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(DASHBOARD_CACHE_PREFIX)) doomed.push(key);
    }
    doomed.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // not fatal
  }
}
