import { useCallback, useEffect, useRef, useState } from 'react';
import { CreditBalanceResponse } from '@/types/api';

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

  const fetchCredits = useCallback(async (force = false) => {
    try {
      setIsLoading(true);
      const data = await loadCredits(force);
      if (!mountedRef.current) return;
      setCredits(data);
      setError(null);
    } catch (err) {
      if (!mountedRef.current) return;
      setError(
        err instanceof Error ? err.message : 'Failed to fetch credit balance',
      );
    } finally {
      if (mountedRef.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    fetchCredits();
    const interval = setInterval(() => {
      fetchCredits();
    }, CACHE_DURATION);

    return () => {
      mountedRef.current = false;
      clearInterval(interval);
    };
  }, [fetchCredits]);

  const refetch = useCallback(() => {
    fetchCredits(true);
  }, [fetchCredits]);

  return { credits, isLoading, error, refetch };
}
