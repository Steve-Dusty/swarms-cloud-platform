import { useCallback, useEffect, useRef, useState } from 'react';
import { CreditBalanceResponse } from '@/types/api';
import {
  readDashboardCache,
  writeDashboardCache,
} from '@/lib/cache/dashboard-cache';

const CACHE_NAME = 'credits';

// Matches the /api/credits server cache TTL — polling faster than this only
// re-pays the request overhead to read the same cached payload.
const CACHE_DURATION = 90_000;

// Shared across all mounted instances (the navbar's CreditBalance is on every
// page, and the dashboard mounts a second instance): one fetch serves all of
// them instead of each instance requesting and polling independently.
let cached: { data: CreditBalanceResponse; fetchedAt: number } | null = null;
let inFlight: Promise<CreditBalanceResponse> | null = null;

async function loadCredits(force: boolean): Promise<CreditBalanceResponse> {
  if (!force && cached && Date.now() - cached.fetchedAt < CACHE_DURATION) {
    return cached.data;
  }
  if (!force && inFlight) return inFlight;

  const request = (async () => {
    try {
      const url = force ? '/api/credits?refresh=1' : '/api/credits';
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to fetch credit balance');
      }
      const data: CreditBalanceResponse = await response.json();
      cached = { data, fetchedAt: Date.now() };
      void writeDashboardCache(CACHE_NAME, data);
      return data;
    } finally {
      inFlight = null;
    }
  })();
  inFlight = request;
  return request;
}

export function useCredits() {
  const [credits, setCredits] = useState<CreditBalanceResponse | null>(
    cached?.data ?? null,
  );
  const [isLoading, setIsLoading] = useState(!cached);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  const fetchCredits = useCallback(
    async (opts?: { force?: boolean; background?: boolean }) => {
      try {
        if (!opts?.background) setIsLoading(true);
        const data = await loadCredits(Boolean(opts?.force));
        if (!mountedRef.current) return;
        setCredits(data);
        setError(null);
      } catch (err) {
        if (!mountedRef.current) return;
        // A failed background revalidation keeps showing the seeded data.
        if (opts?.background) return;
        setError(
          err instanceof Error ? err.message : 'Failed to fetch credit balance',
        );
      } finally {
        if (mountedRef.current) setIsLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    (async () => {
      // Stale-while-revalidate across page refreshes: seed the module cache
      // from localStorage, paint it, then only hit the network if stale.
      if (!cached) {
        const seed = await readDashboardCache<CreditBalanceResponse>(CACHE_NAME);
        if (seed && !cached) {
          cached = { data: seed.data, fetchedAt: seed.fetchedAt };
        }
      }
      if (cancelled) return;
      const seeded = Boolean(cached);
      if (cached && mountedRef.current) {
        setCredits(cached.data);
        setIsLoading(false);
      }
      // loadCredits returns the cache without a request while fresh.
      fetchCredits({ background: seeded });
    })();

    const interval = setInterval(() => {
      fetchCredits({ background: true });
    }, CACHE_DURATION);

    return () => {
      cancelled = true;
      mountedRef.current = false;
      clearInterval(interval);
    };
  }, [fetchCredits]);

  const refetch = useCallback(() => {
    fetchCredits({ force: true });
  }, [fetchCredits]);

  return { credits, isLoading, error, refetch };
}
