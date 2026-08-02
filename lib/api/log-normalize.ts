/**
 * Pure normalizers for the upstream `/v1/swarm/logs` payload, whose shape
 * varies by endpoint (keys arrive as `data`/`payload`/`request`, usage as
 * `usage`/`metadata`/inline, and so on).
 *
 * Kept free of React and of `server-only` so both the client hook
 * (`lib/hooks/useSwarmLogs`) and the server routes that assemble a payload for
 * the browser can share one definition of "a log entry".
 */

export type SwarmLogEntry = {
  id: string;
  timestamp: string | null;
  agentName: string | null;
  endpoint: string | null;
  task: string | null;
  response: unknown;
  success: boolean;
  usage: {
    input_tokens?: number;
    output_tokens?: number;
    total_tokens?: number;
    total_cost?: number;
  } | null;
  raw: unknown;
};

function pickString(
  obj: Record<string, unknown> | null | undefined,
  keys: string[]
): string | null {
  if (!obj) return null;
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.length > 0) return v;
  }
  return null;
}

function pickRecord(
  obj: Record<string, unknown> | null | undefined,
  keys: string[]
): Record<string, unknown> | null {
  if (!obj) return null;
  for (const k of keys) {
    const v = obj[k];
    if (v && typeof v === 'object' && !Array.isArray(v))
      return v as Record<string, unknown>;
  }
  return null;
}

function normalizeUsage(
  source: Record<string, unknown> | null
): SwarmLogEntry['usage'] {
  if (!source) return null;
  const usage =
    pickRecord(source, ['usage']) ||
    pickRecord(source, ['metadata']) ||
    source;
  const out: NonNullable<SwarmLogEntry['usage']> = {};
  const num = (v: unknown): number | undefined =>
    typeof v === 'number' && Number.isFinite(v) ? v : undefined;

  out.input_tokens = num(usage.input_tokens) ?? num((source as any).input_tokens);
  out.output_tokens =
    num(usage.output_tokens) ?? num((source as any).output_tokens);
  out.total_tokens =
    num(usage.total_tokens) ?? num((source as any).total_tokens);
  out.total_cost = num(usage.total_cost) ?? num((source as any).total_cost);

  if (
    out.input_tokens === undefined &&
    out.output_tokens === undefined &&
    out.total_tokens === undefined &&
    out.total_cost === undefined
  ) {
    return null;
  }
  return out;
}

export function normalizeLogEntry(raw: unknown, idx: number): SwarmLogEntry {
  const obj =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : ({} as Record<string, unknown>);

  const data = pickRecord(obj, ['data', 'payload', 'request', 'body']);
  const response = pickRecord(obj, ['response', 'output', 'result']);

  const id =
    pickString(obj, ['id', 'log_id', 'request_id', 'job_id']) ||
    pickString(data, ['id', 'job_id', 'request_id']) ||
    `log-${idx}`;

  const timestamp =
    pickString(obj, ['timestamp', 'created_at', 'createdAt', 'time']) ||
    pickString(data, ['timestamp', 'created_at']) ||
    pickString(response, ['timestamp', 'created_at']);

  const agentName =
    pickString(obj, ['agent_name', 'name']) ||
    pickString(data, ['agent_name', 'name']) ||
    pickString(pickRecord(data, ['agent_config']), ['agent_name', 'name']) ||
    pickString(response, ['name']);

  const endpoint =
    pickString(obj, ['endpoint', 'route', 'path', 'url']) ||
    pickString(data, ['endpoint', 'route', 'path']);

  const task =
    pickString(obj, ['task', 'prompt', 'query', 'input']) ||
    pickString(data, ['task', 'prompt', 'query', 'input']);

  const successFlag =
    typeof obj.success === 'boolean'
      ? (obj.success as boolean)
      : typeof obj.status === 'string'
      ? !/error|fail/i.test(obj.status as string)
      : true;

  const usage =
    normalizeUsage(response) ||
    normalizeUsage(data) ||
    normalizeUsage(obj);

  return {
    id,
    timestamp,
    agentName,
    endpoint,
    task,
    response: response ?? obj.response ?? obj.output ?? obj.result ?? null,
    success: successFlag,
    usage,
    raw,
  };
}

export function extractLogsArray(payload: unknown): unknown[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  if (typeof payload === 'object') {
    const rec = payload as Record<string, unknown>;
    if (Array.isArray(rec.logs)) return rec.logs;
    if (Array.isArray(rec.data)) return rec.data;
    if (Array.isArray(rec.results)) return rec.results;
    if (rec.logs && typeof rec.logs === 'object') {
      // Could be { logs: { items: [...] } }
      const inner = rec.logs as Record<string, unknown>;
      if (Array.isArray(inner.items)) return inner.items;
      if (Array.isArray(inner.data)) return inner.data;
    }
  }
  return [];
}

/** Newest first, entries with no timestamp last. Sorts in place. */
export function sortLogsNewestFirst(entries: SwarmLogEntry[]): SwarmLogEntry[] {
  return entries.sort((a, b) => {
    const ta = a.timestamp ? new Date(a.timestamp).getTime() : 0;
    const tb = b.timestamp ? new Date(b.timestamp).getTime() : 0;
    return tb - ta;
  });
}

/**
 * The subset of a log entry the dashboard actually renders.
 *
 * `task`, `response`, and `raw` carry the bulk of a log's bytes — full prompt
 * text and full model output — and no dashboard card reads them. The
 * dashboard endpoint sends this shape instead of the full entry. The pages
 * that *do* inspect those fields (history, observability) keep using
 * `useSwarmLogs` and receive complete `SwarmLogEntry` values.
 */
export type DashboardLogEntry = Pick<
  SwarmLogEntry,
  'id' | 'timestamp' | 'agentName' | 'endpoint' | 'success' | 'usage'
>;

export function toDashboardLogEntry(entry: SwarmLogEntry): DashboardLogEntry {
  return {
    id: entry.id,
    timestamp: entry.timestamp,
    agentName: entry.agentName,
    endpoint: entry.endpoint,
    success: entry.success,
    usage: entry.usage,
  };
}
