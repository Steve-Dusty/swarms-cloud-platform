'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Copy,
  Check,
  ArrowUpRight,
  KeyRound,
  Search,
  Play,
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
  type LucideIcon,
} from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { SnippetPreview } from '@/components/ui/SnippetPreview';
import {
  swarmRunPayload,
  buildSwarmFaqs,
  swarmHref,
  categoryLabel,
  categoryTone,
  type SwarmTypeMetadata,
} from '@/lib/swarms/types';

/**
 * Per-architecture icons. Purely decorative: any swarm type without an entry
 * falls back to a generic chip, so a type added to the API still renders.
 */
const SWARM_ICONS: Record<string, LucideIcon> = {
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

function swarmIcon(type: string): LucideIcon {
  return SWARM_ICONS[type] ?? Cpu;
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const onClick = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      // ignore
    }
  };
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center justify-center w-7 h-7 rounded-md border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition-colors flex-shrink-0"
      aria-label={label}
      title={label}
    >
      {copied ? (
        <Check className="w-3.5 h-3.5 text-success" />
      ) : (
        <Copy className="w-3.5 h-3.5" />
      )}
    </button>
  );
}

function SectionTitle({
  children,
  subtitle,
}: {
  children: React.ReactNode;
  subtitle?: string;
}) {
  return (
    <div className="mb-3">
      <h2 className="text-sm font-semibold tracking-tight text-foreground">
        {children}
      </h2>
      {subtitle && (
        <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
      )}
    </div>
  );
}

function InfoRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 border-b border-border last:border-b-0">
      <span className="text-xs text-muted-foreground flex-shrink-0">
        {label}
      </span>
      <span className="text-xs text-foreground text-right min-w-0">
        {children}
      </span>
    </div>
  );
}

function StepCard({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4 sm:p-5">
      <div className="flex items-center gap-2.5 mb-3">
        <span className="w-6 h-6 rounded-full bg-subtle border border-border text-[11px] font-semibold text-muted-foreground inline-flex items-center justify-center tabular-nums flex-shrink-0">
          {n}
        </span>
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      </div>
      {children}
    </div>
  );
}

export function SwarmDetailClient({
  meta,
  related,
}: {
  meta: SwarmTypeMetadata;
  related: SwarmTypeMetadata[];
}) {
  const type = meta.swarm_type;
  const Icon = swarmIcon(type);
  const runPayload = swarmRunPayload(meta);
  const faqs = buildSwarmFaqs(meta);

  return (
    <div className="page-wrapper">
      <Navbar />

      <main className="page-main px-4 sm:px-6 lg:px-8 py-6 lg:py-8 box-border">
        <div className="max-w-5xl mx-auto w-full">
          <Link
            href="/swarms"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors mb-5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All swarm types
          </Link>

          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-8">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-md bg-subtle border border-border flex items-center justify-center flex-shrink-0">
                <Icon className="w-5 h-5 text-muted-foreground" />
              </div>
              <div className="min-w-0">
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                  {meta.name}
                </h1>
                <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                  <code className="text-xs font-mono text-muted-foreground">
                    {type}
                  </code>
                  <CopyButton value={type} label="Copy swarm type" />
                  <span
                    className={`inline-flex items-center px-1.5 h-5 rounded-sm text-[10px] font-medium border ${categoryTone(
                      meta.category
                    )}`}
                  >
                    {categoryLabel(meta.category)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              <Link
                href={`/playground?swarm_type=${encodeURIComponent(type)}`}
                className="inline-flex items-center gap-1.5 justify-center h-9 px-4 text-sm font-medium rounded-md bg-foreground text-background hover:bg-foreground/90 border border-foreground transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                Playground
              </Link>
            </div>
          </div>

          {/* Overview */}
          <section className="mb-8">
            <p className="text-sm text-foreground/90 leading-relaxed max-w-3xl">
              {meta.description}
            </p>
          </section>

          {/* At a glance */}
          <section className="mb-8">
            <SectionTitle>At a glance</SectionTitle>
            <div className="rounded-lg border border-border bg-card px-4">
              <InfoRow label="Category">{categoryLabel(meta.category)}</InfoRow>
              <InfoRow label="swarm_type">
                <code className="font-mono">{type}</code>
              </InfoRow>
              <InfoRow label="Endpoint">
                <code className="font-mono">POST /v1/swarm/completions</code>
              </InfoRow>
              <InfoRow label="Tuning parameters">
                {meta.parameters.length > 0 ? (
                  <span className="inline-flex flex-wrap gap-1 justify-end">
                    {meta.parameters.map((p) => (
                      <code
                        key={p}
                        className="font-mono text-[11px] px-1 py-0.5 rounded bg-subtle border border-border"
                      >
                        {p}
                      </code>
                    ))}
                  </span>
                ) : (
                  <span className="text-muted-foreground">
                    None (uses common fields)
                  </span>
                )}
              </InfoRow>
              <InfoRow label="Documentation">
                {meta.documentation_url ? (
                  <a
                    href={meta.documentation_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-accent hover:underline"
                  >
                    Read the docs
                    <ArrowUpRight className="w-3 h-3" />
                  </a>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </InfoRow>
            </div>
          </section>

          {/* Best for */}
          {meta.best_for.length > 0 && (
            <section className="mb-8">
              <SectionTitle>Best for</SectionTitle>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {meta.best_for.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2 text-sm text-foreground/90 rounded-lg border border-border bg-card p-3"
                  >
                    <Check className="w-4 h-4 text-success flex-shrink-0 mt-0.5" />
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Quickstart */}
          <section className="mb-8">
            <SectionTitle subtitle="Get a key, discover swarm types from the API, then run this architecture. Code examples in cURL, Python, TypeScript, Go, and JSON.">
              Quickstart
            </SectionTitle>
            <div className="flex flex-col gap-4">
              <StepCard n={1} title="Get your Swarms API key">
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Create a key, then export it as{' '}
                  <code className="font-mono text-xs px-1 py-0.5 rounded bg-subtle border border-border">
                    SWARMS_API_KEY
                  </code>{' '}
                  in your environment.
                </p>
                <a
                  href="https://swarms.world/platform/api-keys"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 mt-3 text-sm text-accent hover:underline"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  swarms.world/platform/api-keys
                  <ArrowUpRight className="w-3 h-3" />
                </a>
              </StepCard>

              <StepCard n={2} title="Discover the available swarm types">
                <p className="text-sm text-muted-foreground leading-relaxed mb-3 inline-flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5" />
                  List every supported{' '}
                  <code className="font-mono text-xs px-1 py-0.5 rounded bg-subtle border border-border">
                    swarm_type
                  </code>{' '}
                  from the API.
                </p>
                <SnippetPreview
                  endpoint="/v1/swarms/available"
                  method="GET"
                  title="List available swarm types"
                />
              </StepCard>

              <StepCard n={3} title={`Run a ${meta.name} swarm`}>
                <p className="text-sm text-muted-foreground leading-relaxed mb-3">
                  Send a task with{' '}
                  <code className="font-mono text-xs px-1 py-0.5 rounded bg-subtle border border-border">
                    swarm_type: &quot;{type}&quot;
                  </code>{' '}
                  to the swarm completions endpoint.
                </p>
                <SnippetPreview
                  endpoint="/v1/swarm/completions"
                  method="POST"
                  payload={runPayload}
                  title={`Run ${meta.name}`}
                />
              </StepCard>
            </div>
          </section>

          {/* Related architectures */}
          {related.length > 0 && (
            <section className="mb-8">
              <SectionTitle
                subtitle={`Other ${categoryLabel(
                  meta.category
                ).toLowerCase()} architectures`}
              >
                Related swarm types
              </SectionTitle>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {related.map((entry) => {
                  const RelIcon = swarmIcon(entry.swarm_type);
                  return (
                    <Link
                      key={entry.swarm_type}
                      href={swarmHref(entry.swarm_type)}
                      className="group rounded-lg border border-border bg-card p-3 flex items-start gap-2.5 min-w-0 transition-colors hover:border-border-strong hover:bg-muted/40"
                    >
                      <div className="w-8 h-8 rounded-md bg-subtle border border-border flex items-center justify-center flex-shrink-0">
                        <RelIcon className="w-4 h-4 text-muted-foreground" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-foreground truncate">
                          {entry.name}
                        </div>
                        <div className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                          {entry.description}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {/* FAQ */}
          <section>
            <SectionTitle>FAQ</SectionTitle>
            <div className="flex flex-col gap-2">
              {faqs.map((faq) => (
                <div
                  key={faq.question}
                  className="rounded-lg border border-border bg-card p-4"
                >
                  <h3 className="text-sm font-medium text-foreground mb-1.5">
                    {faq.question}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {faq.answer}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
