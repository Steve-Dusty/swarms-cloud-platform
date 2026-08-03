'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Navbar } from '@/components/layout/Navbar';
import { SearchBar } from '@/components/ui/SearchBar';
import { JsonLd } from '@/components/seo/JsonLd';
import { apiFetch } from '@/lib/api/client-fetch';
import { pageBreadcrumbJsonLd } from '@/lib/seo';
import {
  swarmHref,
  categoryLabel,
  categoryTone,
  type SwarmTypeMetadata,
} from '@/lib/swarms/types';
import {
  Network,
  Loader2,
  RefreshCw,
  XCircle,
  Copy,
  Check,
  ArrowRightLeft,
  Layers,
  ListOrdered,
  GitBranch,
  MessageSquare,
  Route,
  Workflow,
  Sparkles,
  Vote,
  Scale,
  Boxes,
  Grid3x3,
  Users,
  Gavel,
  RotateCw,
  ClipboardList,
  Cpu,
} from 'lucide-react';

/**
 * Per-architecture icons. Purely decorative: any swarm type without an entry
 * falls back to a generic chip, so a type added to the API still renders.
 * Everything else on this page — names, descriptions, categories — comes from
 * `swarm_types_metadata` on /v1/swarms/available.
 */
const SWARM_ICONS: Record<string, React.ComponentType<{ className?: string }>> =
  {
    AgentRearrange: ArrowRightLeft,
    MixtureOfAgents: Layers,
    SequentialWorkflow: ListOrdered,
    ConcurrentWorkflow: GitBranch,
    GroupChat: MessageSquare,
    MultiAgentRouter: Route,
    HierarchicalSwarm: Workflow,
    auto: Sparkles,
    MajorityVoting: Vote,
    CouncilAsAJudge: Scale,
    HeavySwarm: Boxes,
    BatchedGridWorkflow: Grid3x3,
    LLMCouncil: Users,
    DebateWithJudge: Gavel,
    RoundRobin: RotateCw,
    PlannerWorkerSwarm: ClipboardList,
  };

function swarmIcon(
  typeId: string
): React.ComponentType<{ className?: string }> {
  return SWARM_ICONS[typeId] ?? Cpu;
}

/**
 * Fallback entry for a swarm type the API listed in `swarm_types` but did not
 * describe in `swarm_types_metadata`.
 */
function placeholderMeta(typeId: string): SwarmTypeMetadata {
  return {
    swarm_type: typeId,
    name: typeId,
    description: 'No description available for this swarm type.',
    category: 'auto',
    best_for: [],
    parameters: [],
    documentation_url: null,
  };
}

export default function SwarmsPage() {
  const [metas, setMetas] = useState<SwarmTypeMetadata[]>([]);
  const [timestamp, setTimestamp] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const load = async (refresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const url = refresh ? '/api/swarms?refresh=1' : '/api/swarms';
      const res = await apiFetch(url, { method: 'GET' });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error || `Request failed (${res.status})`);
      }
      const data = await res.json();

      // Prefer the rich metadata; fall back to the plain type list for an API
      // that predates swarm_types_metadata.
      const metadata: unknown = data?.swarm_types_metadata;
      if (Array.isArray(metadata) && metadata.length > 0) {
        setMetas(metadata as SwarmTypeMetadata[]);
      } else {
        const list: unknown = data?.swarm_types ?? data?.types ?? data;
        const ids = Array.isArray(list)
          ? list.filter((t): t is string => typeof t === 'string')
          : [];
        setMetas(ids.map(placeholderMeta));
      }
      setTimestamp(typeof data?.timestamp === 'string' ? data.timestamp : null);
    } catch (e: any) {
      setError(e?.message || 'Failed to load swarm types');
      setMetas([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(false);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return metas;
    return metas.filter((meta) =>
      [meta.swarm_type, meta.name, meta.description, meta.category]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [metas, query]);

  const handleCopy = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1200);
    } catch {
      // ignore
    }
  };

  return (
    <div className="page-wrapper">
      <JsonLd data={pageBreadcrumbJsonLd('Swarm Types', '/swarms')} />
      <Navbar />

      <main className="page-main px-4 sm:px-6 lg:px-8 py-6 lg:py-8 box-border">
        <div className="max-w-7xl mx-auto w-full">
          <div className="flex flex-col gap-1 mb-6">
            <p className="text-xs text-muted-foreground">Catalog</p>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
              Swarm types
            </h1>
            <p className="text-sm text-muted-foreground max-w-2xl">
              Every multi-agent architecture supported by the Swarms API
              (<code className="text-foreground">/v1/swarms/available</code>).
            </p>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-5 pb-4 border-b border-border">
            <div className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
              <span className="px-2 h-6 rounded-md border border-border bg-subtle inline-flex items-center tabular-nums">
                {filtered.length} of {metas.length}
              </span>
              {timestamp && (
                <span className="px-2 h-6 rounded-md border border-border bg-subtle inline-flex items-center text-muted-foreground">
                  As of {new Date(timestamp).toLocaleString()}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 lg:w-80">
              <SearchBar
                value={query}
                onChange={setQuery}
                placeholder="Search swarm types…"
                className="flex-1"
              />
              <button
                type="button"
                onClick={() => load(true)}
                disabled={loading}
                aria-label="Refresh"
                title="Refresh"
                className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-50 flex-shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                />
              </button>
            </div>
          </div>

          {loading && metas.length === 0 ? (
            <div className="rounded-lg border border-border bg-card p-10 text-center">
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-3 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Loading swarm types…</p>
            </div>
          ) : error ? (
            <div className="rounded-lg border border-border bg-card p-10 text-center">
              <XCircle className="w-5 h-5 mx-auto mb-3 text-danger" />
              <p className="text-sm text-foreground mb-2">{error}</p>
              <button
                type="button"
                onClick={() => load(true)}
                className="text-sm text-accent hover:underline"
              >
                Retry
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center min-h-[300px] rounded-lg border border-dashed border-border bg-subtle/50 p-10">
              <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-4">
                <Network className="w-5 h-5 text-muted-foreground" />
              </div>
              <h3 className="text-base font-semibold tracking-tight text-foreground mb-1.5">
                {metas.length === 0 ? 'No swarm types returned' : 'No swarms match'}
              </h3>
              <p className="text-sm text-muted-foreground text-center max-w-sm">
                {metas.length === 0
                  ? 'The API returned no swarm types for this account.'
                  : 'Try a different search query.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {filtered.map((meta) => (
                <SwarmCard
                  key={meta.swarm_type}
                  meta={meta}
                  onCopy={handleCopy}
                  copied={copiedId === meta.swarm_type}
                />
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function SwarmCard({
  meta,
  onCopy,
  copied,
}: {
  meta: SwarmTypeMetadata;
  onCopy: (id: string) => void;
  copied: boolean;
}) {
  const typeId = meta.swarm_type;
  const Icon = swarmIcon(typeId);

  return (
    <Link
      href={swarmHref(typeId)}
      className="rounded-lg border border-border bg-card p-4 flex flex-col gap-3 transition-colors hover:border-border-strong hover:bg-muted/40"
    >
      <div className="flex items-start justify-between gap-2 min-w-0">
        <div className="flex items-start gap-2 min-w-0">
          <div className="w-8 h-8 rounded-md bg-subtle border border-border flex items-center justify-center flex-shrink-0">
            <Icon className="w-4 h-4 text-muted-foreground" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-foreground truncate">
              {meta.name}
            </div>
            <div className="text-[11px] font-mono text-muted-foreground truncate mt-0.5">
              {typeId}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onCopy(typeId);
          }}
          className="inline-flex items-center justify-center w-7 h-7 rounded-md border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition-colors flex-shrink-0"
          aria-label="Copy swarm type"
          title="Copy swarm type"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-success" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed">
        {meta.description}
      </p>

      <div className="flex items-center gap-1.5 mt-auto pt-1">
        <span
          className={`inline-flex items-center px-1.5 h-5 rounded-sm text-[10px] font-medium border ${categoryTone(
            meta.category
          )}`}
        >
          {categoryLabel(meta.category)}
        </span>
      </div>
    </Link>
  );
}
