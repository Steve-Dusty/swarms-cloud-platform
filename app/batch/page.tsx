'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Navbar } from '@/components/layout/Navbar';
import { PremiumEndpointGate } from '@/components/billing/PremiumEndpointGate';
import { Modal } from '@/components/ui/Modal';
import { AgentConfigsTable } from '@/components/agents/AgentConfigsTable';
import { BatchConfigEditor } from '@/components/batch/BatchConfigEditor';
import { apiFetch } from '@/lib/api/client-fetch';
import { useUIStore } from '@/lib/store/ui-store';
import { useRateLimits } from '@/lib/hooks/useRateLimits';
import { downloadCsv, csvTimestamp } from '@/lib/utils/csv';
import {
  readDashboardCache,
  writeDashboardCache,
} from '@/lib/cache/dashboard-cache';
import {
  BATCH_CHUNK_SIZE,
  MAX_TASKS,
  chunkTasks,
  extractOutputText,
  parseTaskFile,
  parseTaskText,
  usageCost,
  usageTokens,
} from '@/lib/batch/parse';
import { AgentConfig, MODEL_OPTIONS } from '@/types/agent';
import {
  CircleAlert,
  Download,
  Layers,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';

type RowStatus = 'pending' | 'running' | 'ok' | 'error' | 'skipped';
type ResultFilter = 'all' | 'ok' | 'failed';

interface BatchRow {
  task: string;
  status: RowStatus;
  output: string;
  tokens: number;
  cost: number;
  error?: string;
}

interface SavedRun {
  taskText: string;
  config: AgentConfig;
  rows: BatchRow[];
}

const CONCURRENT_CHUNKS = 2;
const RUN_CACHE_NAME = 'batch-last-run';

const EXAMPLE_TASKS = [
  'Summarize the key risks of relying on a single LLM provider.',
  'Write a one-paragraph product description for a smart coffee mug.',
  'List five test cases for an email validation function.',
].join('\n');

const STATUS_STYLES: Record<RowStatus, string> = {
  pending: 'bg-subtle text-muted-foreground border-border',
  running: 'bg-accent/10 text-accent border-accent/30',
  ok: 'bg-success/10 text-success border-success/30',
  error: 'bg-danger/10 text-danger border-danger/30',
  skipped: 'bg-subtle text-muted-foreground border-border',
};

function defaultConfig(): AgentConfig {
  return {
    agent_name: 'Batch Agent',
    description: '',
    model_name: MODEL_OPTIONS[0]?.value || 'gpt-5.4',
    role: 'worker',
    system_prompt: '',
    temperature: 0.7,
    max_loops: 1,
    max_tokens: 8192,
  };
}

function formatEta(ms: number): string {
  const s = Math.max(1, Math.round(ms / 1000));
  if (s < 60) return `~${s}s`;
  return `~${Math.floor(s / 60)}m ${s % 60}s`;
}

export default function BatchPage() {
  const addToast = useUIStore((s) => s.addToast);
  const { rateLimits } = useRateLimits();

  const [taskText, setTaskText] = useState('');
  const [fileWarnings, setFileWarnings] = useState<string[]>([]);
  const [config, setConfig] = useState<AgentConfig>(defaultConfig);
  const [rows, setRows] = useState<BatchRow[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [runProgress, setRunProgress] = useState<{
    total: number;
    done: number;
  } | null>(null);
  const [etaMs, setEtaMs] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const [filter, setFilter] = useState<ResultFilter>('all');
  const [restored, setRestored] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  // Bumped when a config is imported/restored so the editor remounts and its
  // local input state (e.g. the fallback-models text) picks up new values.
  const [configVersion, setConfigVersion] = useState(0);
  const cancelRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Mirror of `rows` so the async run engine and persistence always see the
  // latest values without depending on state-update timing.
  const rowsRef = useRef<BatchRow[]>([]);

  const commitRows = (updater: (prev: BatchRow[]) => BatchRow[]) => {
    rowsRef.current = updater(rowsRef.current);
    setRows(rowsRef.current);
  };

  const tasks = useMemo(() => parseTaskText(taskText).tasks, [taskText]);
  const chunkCount = Math.ceil(tasks.length / BATCH_CHUNK_SIZE);

  // The batch endpoints are premium-only upstream, gated by the API key's
  // tier at api.swarms.world — NOT by this platform's own Stripe plan, which
  // can disagree (a user can be premium upstream while public.users.tier says
  // free). Pro/Premium/Enterprise all qualify. Only gate when the upstream
  // tier is positively known to be something else; while loading, the run
  // proceeds and any upstream rejection is still handled at request time.
  const upstreamTier = rateLimits?.tier?.trim().toLowerCase() || null;
  const isKnownFree = Boolean(
    upstreamTier && !['pro', 'premium', 'enterprise'].includes(upstreamTier),
  );

  const summary = useMemo(() => {
    let ok = 0;
    let failed = 0;
    let skipped = 0;
    let tokens = 0;
    let cost = 0;
    for (const r of rows) {
      if (r.status === 'ok') ok++;
      if (r.status === 'error') failed++;
      if (r.status === 'skipped') skipped++;
      tokens += r.tokens;
      cost += r.cost;
    }
    return { ok, failed, skipped, tokens, cost };
  }, [rows]);

  const visibleRows = useMemo(() => {
    const indexed = rows.map((row, index) => ({ row, index }));
    if (filter === 'ok') return indexed.filter(({ row }) => row.status === 'ok');
    if (filter === 'failed') {
      return indexed.filter(({ row }) => row.status === 'error');
    }
    return indexed;
  }, [rows, filter]);

  // Restore the last run so an accidental refresh doesn't destroy results.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved = await readDashboardCache<SavedRun>(RUN_CACHE_NAME);
      if (cancelled || !saved || !saved.data.rows.length) return;
      if (rowsRef.current.length) return;
      commitRows(() => saved.data.rows);
      setTaskText(saved.data.taskText);
      setConfig(saved.data.config);
      setConfigVersion((v) => v + 1);
      setRestored(true);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A run in flight is unrecoverable if the tab closes — warn first.
  useEffect(() => {
    if (!isRunning) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isRunning]);

  const handleFile = async (file: File) => {
    const text = await file.text();
    const { tasks: parsed, warnings } = parseTaskFile(file.name, text);
    setTaskText(parsed.join('\n'));
    setFileWarnings(warnings);
    if (parsed.length) {
      addToast({
        type: 'success',
        message: `Loaded ${parsed.length} tasks from ${file.name}`,
        duration: 3000,
      });
    }
  };

  const persistRun = (currentTaskText: string) => {
    void writeDashboardCache<SavedRun>(RUN_CACHE_NAME, {
      taskText: currentTaskText,
      config,
      rows: rowsRef.current,
    });
  };

  const updateByIndices = (
    indices: number[],
    update: (row: BatchRow, offset: number) => BatchRow,
  ) => {
    const positions = new Map(indices.map((rowIndex, k) => [rowIndex, k]));
    commitRows((prev) =>
      prev.map((r, i) =>
        positions.has(i) ? update(r, positions.get(i)!) : r,
      ),
    );
  };

  /** Run the given row indices (the whole list, or just the failed ones). */
  const startRun = async (baseRows: BatchRow[], indices: number[]) => {
    if (!indices.length || isRunning || isKnownFree) return;
    cancelRef.current = false;
    setRunError(null);
    setElapsedMs(null);
    setEtaMs(null);
    setFilter('all');
    setRestored(false);
    commitRows(() => {
      const targets = new Set(indices);
      return baseRows.map((r, i) =>
        targets.has(i)
          ? {
              ...r,
              status: 'pending' as RowStatus,
              output: '',
              tokens: 0,
              cost: 0,
              error: undefined,
            }
          : r,
      );
    });
    setRunProgress({ total: indices.length, done: 0 });
    setIsRunning(true);
    const startedAt = Date.now();
    const chunks = chunkTasks(indices);
    let doneTasks = 0;

    const runChunk = async (chunkIndices: number[]) => {
      updateByIndices(chunkIndices, (r) => ({ ...r, status: 'running' }));
      try {
        const res = await apiFetch('/api/batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            agent_config: config,
            tasks: chunkIndices.map((i) => rowsRef.current[i].task),
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          const msg = json?.error || `Request failed (${res.status})`;
          updateByIndices(chunkIndices, (r) => ({
            ...r,
            status: 'error',
            error: msg,
          }));
          // Auth/entitlement failures will fail every chunk the same way
          // (the batch endpoints are premium-only upstream) — stop early.
          if ([401, 402, 403].includes(res.status)) {
            setRunError(msg);
            cancelRef.current = true;
          }
          return;
        }
        const results: unknown[] = Array.isArray(json?.results)
          ? json.results
          : [];
        updateByIndices(chunkIndices, (r, offset) => {
          const item = results[offset] as Record<string, unknown> | undefined;
          if (!item || typeof item !== 'object') {
            return {
              ...r,
              status: 'error',
              error: 'No result returned for this task.',
            };
          }
          const success = item.success !== false && item.status !== 'error';
          const usage = (item.usage ?? null) as Record<string, unknown> | null;
          return {
            ...r,
            status: success ? 'ok' : 'error',
            output: extractOutputText(item.outputs ?? item.output ?? item.result),
            tokens: usageTokens(usage),
            cost: usageCost(usage),
            error: success
              ? undefined
              : String(item.detail ?? item.error ?? 'Run failed'),
          };
        });
      } catch (e) {
        updateByIndices(chunkIndices, (r) => ({
          ...r,
          status: 'error',
          error: e instanceof Error ? e.message : 'Request failed',
        }));
      } finally {
        doneTasks += chunkIndices.length;
        setRunProgress({ total: indices.length, done: doneTasks });
        const elapsed = Date.now() - startedAt;
        const remaining = indices.length - doneTasks;
        setEtaMs(remaining > 0 ? (elapsed / doneTasks) * remaining : null);
        persistRun(taskText);
      }
    };

    let next = 0;
    const workers = Array.from(
      { length: Math.min(CONCURRENT_CHUNKS, chunks.length) },
      async () => {
        while (!cancelRef.current) {
          const chunkIndex = next++;
          if (chunkIndex >= chunks.length) break;
          await runChunk(chunks[chunkIndex]);
        }
      },
    );
    await Promise.all(workers);

    if (cancelRef.current) {
      commitRows((prev) =>
        prev.map((r) =>
          r.status === 'pending' || r.status === 'running'
            ? { ...r, status: 'skipped', error: 'Not run (stopped early).' }
            : r,
        ),
      );
    }
    setElapsedMs(Date.now() - startedAt);
    setEtaMs(null);
    setIsRunning(false);
    persistRun(taskText);
  };

  const runAll = () => {
    const baseRows: BatchRow[] = tasks.map((task) => ({
      task,
      status: 'pending',
      output: '',
      tokens: 0,
      cost: 0,
    }));
    startRun(
      baseRows,
      baseRows.map((_, i) => i),
    );
  };

  const retryFailed = () => {
    const indices = rowsRef.current
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => r.status === 'error' || r.status === 'skipped')
      .map(({ i }) => i);
    startRun(rowsRef.current, indices);
  };

  const clearResults = () => {
    commitRows(() => []);
    setRunProgress(null);
    setElapsedMs(null);
    setRunError(null);
    setRestored(false);
    void writeDashboardCache<SavedRun>(RUN_CACHE_NAME, {
      taskText: '',
      config,
      rows: [],
    });
  };

  const stop = () => {
    cancelRef.current = true;
  };

  const exportCsv = () => {
    downloadCsv(
      `batch-run-${csvTimestamp()}.csv`,
      ['task', 'status', 'output', 'total_tokens', 'cost'],
      rows.map((r) => [
        r.task,
        r.status,
        r.output || r.error || '',
        r.tokens,
        r.cost,
      ]),
    );
  };

  const retryableCount = summary.failed + summary.skipped;
  const hasResults = rows.some((r) => r.status === 'ok' || r.status === 'error');

  return (
    <div className="page-wrapper">
      <Navbar />
      <PremiumEndpointGate feature="Batch runs" />

      <main className="page-main px-4 sm:px-6 lg:px-8 py-6 lg:py-8 box-border">
        <div className="max-w-7xl mx-auto w-full">
          <div className="flex flex-col gap-1 mb-6">
            <p className="text-xs text-muted-foreground">Run at scale</p>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground flex items-center gap-2.5">
              <Layers className="w-6 h-6 text-accent" />
              Batch runs
            </h1>
            <p className="text-sm text-muted-foreground max-w-2xl">
              Run one agent configuration over a list of tasks through the
              batch completions endpoint. Results stream in as each request
              finishes.
            </p>
          </div>

          {isKnownFree && (
            <div className="rounded-md border border-accent/30 bg-accent/10 px-3 py-2.5 flex items-start gap-2 text-sm text-foreground mb-6">
              <Sparkles className="w-4 h-4 mt-0.5 flex-shrink-0 text-accent" />
              <span>
                Batch runs use a premium-only API endpoint. Upgrade to{' '}
                <strong>Pro or Premium</strong> to run batches —{' '}
                <Link href="/settings" className="text-accent hover:underline">
                  upgrade in Settings
                </Link>
                .
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
            {/* Tasks */}
            <section className="rounded-lg border border-border bg-card overflow-hidden flex flex-col">
              <div className="flex items-center gap-2 px-3 h-11 border-b border-border bg-subtle/50">
                <span className="text-sm font-medium text-foreground flex-1">
                  Tasks
                </span>
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {tasks.length} / {MAX_TASKS}
                  {tasks.length > 0 && (
                    <>
                      {' '}
                      · {chunkCount} request{chunkCount === 1 ? '' : 's'} of ≤
                      {BATCH_CHUNK_SIZE}
                    </>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isRunning}
                  className="inline-flex items-center gap-1.5 h-7 px-2 rounded-md text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-40"
                  title="Upload a CSV (first column) or JSON array of tasks"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload CSV / JSON
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.json,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFile(f);
                    e.target.value = '';
                  }}
                />
              </div>
              <textarea
                value={taskText}
                onChange={(e) => {
                  setTaskText(e.target.value);
                  setFileWarnings([]);
                }}
                disabled={isRunning}
                placeholder={'One task per line…\nSummarize the Q3 report\nDraft a launch tweet for the new API'}
                rows={12}
                className="flex-1 w-full bg-input text-foreground text-sm font-mono px-3 py-2.5 placeholder:text-muted-foreground resize-none focus:outline-none disabled:opacity-60"
              />
              {fileWarnings.length > 0 && (
                <div className="px-3 py-2 border-t border-border text-xs text-warning space-y-0.5">
                  {fileWarnings.map((w) => (
                    <div key={w}>{w}</div>
                  ))}
                </div>
              )}
            </section>

            {/* Config */}
            <BatchConfigEditor
              key={configVersion}
              config={config}
              disabled={isRunning}
              onChange={(patch) => setConfig((c) => ({ ...c, ...patch }))}
              onImport={() => setImportOpen(true)}
            />
          </div>

          {/* Run bar */}
          <div className="flex flex-wrap items-center gap-3 mb-6">
            {isRunning ? (
              <button
                type="button"
                onClick={stop}
                className="inline-flex items-center gap-2 h-10 px-4 rounded-md border border-border bg-card text-foreground text-sm font-medium hover:text-danger hover:border-danger/40 transition-colors"
              >
                <Square className="w-3.5 h-3.5" />
                Stop after current requests
              </button>
            ) : (
              <button
                type="button"
                onClick={runAll}
                disabled={tasks.length === 0 || isKnownFree}
                className="inline-flex items-center gap-2 h-10 px-4 rounded-md bg-foreground text-background text-sm font-medium hover:bg-foreground/90 transition-colors disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                Run {tasks.length > 0 ? `${tasks.length} tasks` : 'batch'}
              </button>
            )}

            {!isRunning && retryableCount > 0 && (
              <button
                type="button"
                onClick={retryFailed}
                disabled={isKnownFree}
                className="inline-flex items-center gap-1.5 h-10 px-3 rounded-md border border-border bg-card text-sm text-foreground hover:bg-muted transition-colors disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry {retryableCount} failed
              </button>
            )}

            {runProgress && (isRunning || runProgress.done < runProgress.total) && (
              <div
                className="flex items-center gap-2 text-xs text-muted-foreground"
                aria-live="polite"
              >
                {isRunning && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span className="tabular-nums">
                  {runProgress.done} of {runProgress.total} tasks
                  {etaMs != null && isRunning ? ` · ${formatEta(etaMs)} left` : ''}
                </span>
                <div className="w-40 h-1.5 rounded-full bg-subtle overflow-hidden">
                  <div
                    className="h-full bg-accent transition-all"
                    style={{
                      width: `${runProgress.total ? (runProgress.done / runProgress.total) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {hasResults && !isRunning && (
              <>
                <button
                  type="button"
                  onClick={exportCsv}
                  className="inline-flex items-center gap-1.5 h-10 px-3 rounded-md border border-border bg-card text-sm text-foreground hover:bg-muted transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={clearResults}
                  className="inline-flex items-center gap-1.5 h-10 px-3 rounded-md border border-border bg-card text-sm text-muted-foreground hover:text-danger hover:border-danger/40 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </button>
              </>
            )}
          </div>

          {restored && rows.length > 0 && (
            <p className="text-xs text-muted-foreground mb-4">
              Restored your last run from this browser.
            </p>
          )}

          {runError && (
            <div className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2.5 flex items-start gap-2 text-sm text-danger mb-6">
              <CircleAlert className="w-4 h-4 mt-0.5 flex-shrink-0" />
              <span>{runError}</span>
            </div>
          )}

          {/* Summary */}
          {rows.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-4">
              <SummaryTile label="Tasks" value={String(rows.length)} />
              <SummaryTile label="Succeeded" value={String(summary.ok)} />
              <SummaryTile
                label="Failed"
                value={String(summary.failed)}
                sub={summary.skipped ? `+ ${summary.skipped} skipped` : undefined}
              />
              <SummaryTile
                label="Total tokens"
                value={summary.tokens.toLocaleString()}
              />
              <SummaryTile
                label="Total cost"
                value={`$${summary.cost.toFixed(4)}`}
                sub={
                  elapsedMs != null
                    ? `in ${(elapsedMs / 1000).toFixed(1)}s`
                    : undefined
                }
              />
            </div>
          )}

          {/* Filters */}
          {rows.length > 0 && (
            <div className="flex items-center gap-1.5 mb-3">
              <FilterPill
                active={filter === 'all'}
                onClick={() => setFilter('all')}
                label={`All (${rows.length})`}
              />
              <FilterPill
                active={filter === 'ok'}
                onClick={() => setFilter('ok')}
                label={`Succeeded (${summary.ok})`}
              />
              <FilterPill
                active={filter === 'failed'}
                onClick={() => setFilter('failed')}
                label={`Failed (${summary.failed})`}
              />
            </div>
          )}

          {/* Results */}
          {rows.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border bg-card p-10 text-center">
              <Layers className="w-6 h-6 mx-auto mb-3 text-muted-foreground" />
              <p className="text-sm text-foreground mb-1">
                Results appear here, one row per task.
              </p>
              <p className="text-xs text-muted-foreground mb-4 max-w-md mx-auto">
                Add tasks on the left (or upload a CSV / JSON file), configure
                the agent on the right, and run. Each task gets its status,
                output, tokens, and cost.
              </p>
              {tasks.length === 0 && (
                <button
                  type="button"
                  onClick={() => setTaskText(EXAMPLE_TASKS)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-border bg-card text-xs text-foreground hover:bg-muted transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Load example tasks
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-lg border border-border bg-card overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10">
                  <tr className="border-b border-border bg-subtle text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th className="px-3 py-2 w-10">#</th>
                    <th className="px-3 py-2">Task</th>
                    <th className="px-3 py-2 w-24">Status</th>
                    <th className="px-3 py-2">Output</th>
                    <th className="px-3 py-2 w-24 text-right">Tokens</th>
                    <th className="px-3 py-2 w-24 text-right">Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map(({ row: r, index: i }) => (
                    <tr
                      key={i}
                      className="border-b border-border last:border-b-0 align-top"
                    >
                      <td className="px-3 py-2 text-muted-foreground tabular-nums">
                        {i + 1}
                      </td>
                      <td className="px-3 py-2 max-w-[220px]">
                        <div className="truncate text-foreground" title={r.task}>
                          {r.task}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-flex items-center px-1.5 h-5 rounded-sm border text-[10px] font-medium uppercase tracking-wider ${STATUS_STYLES[r.status]}`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="px-3 py-2 max-w-[420px]">
                        {r.output ? (
                          <details>
                            <summary className="cursor-pointer text-foreground/90 truncate">
                              {r.output.slice(0, 120)}
                              {r.output.length > 120 ? '…' : ''}
                            </summary>
                            <pre className="mt-2 whitespace-pre-wrap break-words text-xs text-foreground/80 max-h-72 overflow-y-auto">
                              {r.output}
                            </pre>
                          </details>
                        ) : r.error ? (
                          <span className="text-danger text-xs">{r.error}</span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-foreground/90">
                        {r.tokens ? r.tokens.toLocaleString() : '—'}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-foreground/90">
                        {r.cost ? `$${r.cost.toFixed(4)}` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {visibleRows.length === 0 && (
                <div className="px-3 py-6 text-center text-sm text-muted-foreground">
                  No rows match this filter.
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      <Modal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import saved configuration"
        size="large"
      >
        <AgentConfigsTable
          onSelectConfig={(cfg) => {
            setConfig({ ...cfg });
            setConfigVersion((v) => v + 1);
            setImportOpen(false);
            addToast({
              type: 'success',
              message: `Loaded "${cfg.agent_name}"`,
              duration: 2500,
            });
          }}
        />
      </Modal>
    </div>
  );
}

function FilterPill({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-7 px-2.5 rounded-md text-xs transition-colors ${
        active
          ? 'bg-foreground text-background font-medium'
          : 'border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted'
      }`}
    >
      {label}
    </button>
  );
}

function SummaryTile({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2.5">
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className="text-lg font-semibold tracking-tight text-foreground tabular-nums">
        {value}
      </div>
      {sub && <div className="text-[11px] text-muted-foreground">{sub}</div>}
    </div>
  );
}
