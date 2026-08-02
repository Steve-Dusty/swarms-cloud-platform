'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api/client-fetch';
import {
  extractLogsArray,
  normalizeLogEntry,
  sortLogsNewestFirst,
  type SwarmLogEntry,
} from '@/lib/api/log-normalize';

export type { SwarmLogEntry };

type State = {
  logs: SwarmLogEntry[];
  count: number | null;
  isLoading: boolean;
  error: string | null;
};

export function useSwarmLogs() {
  const [state, setState] = useState<State>({
    logs: [],
    count: null,
    isLoading: true,
    error: null,
  });

  const fetchLogs = useCallback(async (opts?: { force?: boolean }) => {
    setState((s) => ({ ...s, isLoading: true, error: null }));
    try {
      const url = opts?.force ? '/api/logs?refresh=1' : '/api/logs';
      const res = await apiFetch(url, { method: 'GET' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error || `Request failed (${res.status})`);
      }
      const data = await res.json();
      const arr = extractLogsArray(data?.logs ?? data);
      const entries = arr.map((r, i) => normalizeLogEntry(r, i));

      sortLogsNewestFirst(entries);

      setState({
        logs: entries,
        count:
          typeof data?.count === 'number' ? (data.count as number) : entries.length,
        isLoading: false,
        error: null,
      });
    } catch (e: any) {
      setState({
        logs: [],
        count: null,
        isLoading: false,
        error: e?.message || 'Failed to load swarm logs',
      });
    }
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const refetch = useCallback(() => fetchLogs({ force: true }), [fetchLogs]);

  return {
    logs: state.logs,
    count: state.count,
    isLoading: state.isLoading,
    error: state.error,
    refetch,
  };
}
