import { useCallback, useEffect, useState } from 'react';
import { MetricsSummaryResponse } from '@/types/api';
import {
  readDashboardCache,
  writeDashboardCache,
} from '@/lib/cache/dashboard-cache';

const CACHE_NAME = 'metrics-summary';
// Matches the /api/metrics/summary server cache TTL: a request within this
// window returns byte-identical data, so we skip it entirely.
const FRESH_MS = 60_000;

export function useMetricsSummary() {
  const [summary, setSummary] = useState<MetricsSummaryResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSummary = useCallback(
    async (opts?: { force?: boolean; background?: boolean }) => {
      try {
        if (!opts?.background) setIsLoading(true);
        const url = opts?.force
          ? '/api/metrics/summary?refresh=1'
          : '/api/metrics/summary';
        const response = await fetch(url, { cache: 'no-store' });

        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw new Error(data.error || 'Failed to fetch metrics summary');
        }

        const data: MetricsSummaryResponse = await response.json();
        setSummary(data);
        setError(null);
        void writeDashboardCache(CACHE_NAME, data);
      } catch (err) {
        // A failed background revalidation keeps showing the seeded data.
        if (opts?.background) return;
        setError(
          err instanceof Error ? err.message : 'Failed to fetch metrics summary',
        );
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Stale-while-revalidate: paint the persisted payload immediately, and
      // only hit the network when it is older than the server's own cache.
      const seed =
        await readDashboardCache<MetricsSummaryResponse>(CACHE_NAME);
      if (cancelled) return;
      if (seed) {
        setSummary(seed.data);
        setIsLoading(false);
        if (Date.now() - seed.fetchedAt < FRESH_MS) return;
        fetchSummary({ background: true });
        return;
      }
      fetchSummary();
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchSummary]);

  const refetch = useCallback(() => {
    fetchSummary({ force: true });
  }, [fetchSummary]);

  return { summary, isLoading, error, refetch };
}
