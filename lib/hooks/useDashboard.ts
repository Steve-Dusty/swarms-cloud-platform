'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api/client-fetch';
import type { DashboardPayload } from '@/app/api/dashboard/route';

const EMPTY_ERRORS: DashboardPayload['errors'] = {
  rateLimits: null,
  configs: null,
  logs: null,
  credits: null,
  summary: null,
};

/**
 * Single fetch backing the whole dashboard. Replaces the five hooks the page
 * used to mount (rate limits, agent configs, swarm logs, credits, metrics
 * summary), which each triggered their own authenticated round trip.
 *
 * Keeps the previous payload while refetching so the cards hold their numbers
 * instead of blanking every time the user hits Refresh.
 */
export function useDashboard() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDashboard = useCallback(async (opts?: { force?: boolean }) => {
    setIsLoading(true);
    try {
      const url = opts?.force ? '/api/dashboard?refresh=1' : '/api/dashboard';
      const res = await apiFetch(url, { method: 'GET' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error || `Request failed (${res.status})`);
      }
      setData((await res.json()) as DashboardPayload);
      setError(null);
    } catch (err) {
      // Leave `data` in place: a failed refresh should not wipe numbers that
      // are still on screen and still broadly accurate.
      setError(
        err instanceof Error ? err.message : 'Failed to load dashboard data',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const refetch = useCallback(
    () => fetchDashboard({ force: true }),
    [fetchDashboard],
  );

  return {
    rateLimits: data?.rateLimits ?? null,
    configs: data?.configs ?? [],
    logs: data?.logs ?? [],
    logCount: data?.logCount ?? null,
    credits: data?.credits ?? null,
    summary: data?.summary ?? null,
    /** Per-section upstream failures; the request itself may still have succeeded. */
    errors: data?.errors ?? EMPTY_ERRORS,
    /** Set when the request itself failed (auth, network, 5xx). */
    error,
    isLoading,
    refetch,
  };
}
