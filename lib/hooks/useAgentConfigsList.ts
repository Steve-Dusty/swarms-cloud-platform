'use client';

import { useCallback, useEffect, useState } from 'react';
import { AgentConfig } from '@/types/agent';
import { apiFetch } from '@/lib/api/client-fetch';
import { normalizeConfigsPayload } from '@/lib/api/agent-configs';

type State = {
  configs: AgentConfig[];
  isLoading: boolean;
  error: string | null;
};

export function useAgentConfigsList() {
  const [state, setState] = useState<State>({
    configs: [],
    isLoading: true,
    error: null,
  });

  const fetchConfigs = useCallback(async (opts?: { force?: boolean }) => {
    setState((s) => ({ ...s, isLoading: true, error: null }));
    try {
      const url = opts?.force
        ? '/api/agents/list?refresh=1'
        : '/api/agents/list';
      const res = await apiFetch(url, { method: 'GET' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error || `Request failed (${res.status})`);
      }
      const data = await res.json();
      const configs = normalizeConfigsPayload(data);
      setState({ configs, isLoading: false, error: null });
    } catch (e: any) {
      setState({
        configs: [],
        isLoading: false,
        error: e?.message || 'Failed to load agent configurations',
      });
    }
  }, []);

  useEffect(() => {
    fetchConfigs();
  }, [fetchConfigs]);

  const refetch = useCallback(
    () => fetchConfigs({ force: true }),
    [fetchConfigs]
  );

  return {
    configs: state.configs,
    isLoading: state.isLoading,
    error: state.error,
    refetch,
  };
}
