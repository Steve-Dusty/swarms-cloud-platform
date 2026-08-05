'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api/client-fetch';
import { entryModelName, flattenModels } from '@/lib/models/catalog';

export type ModelIdsState = {
  /** Deduped model ids from the live catalog; null until the first load resolves. */
  ids: string[] | null;
  loading: boolean;
  error: string | null;
};

let cachedIds: string[] | null = null;
let inflight: Promise<string[]> | null = null;

async function fetchModelIds(): Promise<string[]> {
  const res = await apiFetch('/api/models', {
    method: 'GET',
    cache: 'default',
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body?.error || `Request failed (${res.status})`);
  }
  const data = (await res.json()) as { models?: unknown };
  const ids = new Set<string>();
  for (const entry of flattenModels(data?.models ?? data)) {
    ids.add(entryModelName(entry));
  }
  return Array.from(ids);
}

/**
 * Model ids from /api/models (per-user key, 10h server cache), shared across
 * every picker on the page through a module-level cache so N pickers cost one
 * request. Failures leave `ids` null — callers fall back to free-text entry.
 */
export function useModelIds(): ModelIdsState {
  const [state, setState] = useState<ModelIdsState>(() => ({
    ids: cachedIds,
    loading: cachedIds === null,
    error: null,
  }));

  useEffect(() => {
    if (cachedIds !== null) return;
    let alive = true;
    inflight ??= fetchModelIds();
    inflight
      .then((ids) => {
        cachedIds = ids;
        if (alive) setState({ ids, loading: false, error: null });
      })
      .catch((e: unknown) => {
        inflight = null;
        if (alive) {
          setState({
            ids: null,
            loading: false,
            error: e instanceof Error ? e.message : 'Failed to load models',
          });
        }
      });
    return () => {
      alive = false;
    };
  }, []);

  return state;
}
