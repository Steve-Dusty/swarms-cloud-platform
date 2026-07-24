'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  ArrowDown,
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
  Wand2,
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
  getSwarmArchitecture,
  swarmRunPayload,
  buildSwarmFaqs,
  swarmHref,
  CATEGORY_LABEL,
  CATEGORY_TONE,
  SWARM_ARCHITECTURES,
  type SwarmTopology,
} from '@/lib/swarms/catalog';

/** Per-architecture icons, falling back to a generic chip for unknown types. */
const SWARM_ICONS: Record<string, LucideIcon> = {
  AgentRearrange: ArrowRightLeft,
  MixtureOfAgents: Layers,
  SequentialWorkflow: ListOrdered,
  ConcurrentWorkflow: GitBranch,
  GroupChat: MessageSquare,
  MultiAgentRouter: Route,
  AutoSwarmBuilder: Wand2,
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

/**
 * Lightweight, dependency-free topology diagram. Renders one of six layout
 * primitives (chain, fan-out, fan-in, tree, cycle, grid) from the catalog's
 * topology descriptor using plain flexbox — no chart or diagram library. This
 * is a structural illustration of how agents are wired together, not a
 * performance benchmark.
 */
function TopologyNode({
  label,
  tone = 'default',
}: {
  label: string;
  tone?: 'default' | 'accent';
}) {
  const toneClass =
    tone === 'accent'
      ? 'border-accent/40 bg-accent/10 text-accent'
      : 'border-border bg-subtle text-foreground';
  return (
    <span
      className={`inline-flex items-center justify-center rounded-md border px-2.5 py-1.5 text-xs font-medium text-center ${toneClass}`}
    >
      {label}
    </span>
  );
}

function TopologyRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {children}
    </div>
  );
}

/** chain and cycle share a linear run of nodes; cycle adds a "repeats" marker. */
function LinearNodes({ nodes, repeats }: { nodes: string[]; repeats?: boolean }) {
  return (
    <TopologyRow>
      {nodes.map((n, i) => (
        <React.Fragment key={`${n}-${i}`}>
          <TopologyNode label={n} />
          {i < nodes.length - 1 && (
            <ArrowRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
          )}
        </React.Fragment>
      ))}
      {repeats && (
        <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground ml-1">
          <RotateCw className="w-3.5 h-3.5" />
          repeats
        </span>
      )}
    </TopologyRow>
  );
}

/** fan-out, fan-in and tree are all a hub, a row of nodes, and an optional sink. */
function HubAndSpokes({
  hub,
  nodes,
  sink,
}: {
  hub?: string;
  nodes: string[];
  sink?: string;
}) {
  return (
    <div className="flex flex-col items-center gap-2">
      {hub && (
        <>
          <TopologyNode label={hub} tone="accent" />
          <ArrowDown className="w-4 h-4 text-muted-foreground" />
        </>
      )}
      <TopologyRow>
        {nodes.map((n, i) => (
          <TopologyNode key={`${n}-${i}`} label={n} />
        ))}
      </TopologyRow>
      {sink && (
        <>
          <ArrowDown className="w-4 h-4 text-muted-foreground" />
          <TopologyNode label={sink} tone="accent" />
        </>
      )}
    </div>
  );
}

function TopologyGrid({ nodes }: { nodes: string[] }) {
  const tasks = ['Task 1', 'Task 2'];
  return (
    <div
      className="inline-grid gap-1.5"
      style={{
        gridTemplateColumns: `auto repeat(${nodes.length}, minmax(0, 1fr))`,
      }}
    >
      <span />
      {nodes.map((n, i) => (
        <div
          key={`h-${n}-${i}`}
          className="text-[11px] font-medium text-muted-foreground text-center px-2"
        >
          {n}
        </div>
      ))}
      {tasks.map((t) => (
        <React.Fragment key={t}>
          <div className="text-[11px] font-medium text-muted-foreground pr-2 flex items-center">
            {t}
          </div>
          {nodes.map((n, i) => (
            <div
              key={`${t}-${n}-${i}`}
              className="h-7 rounded-md border border-border bg-subtle flex items-center justify-center"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-accent" />
            </div>
          ))}
        </React.Fragment>
      ))}
    </div>
  );
}

function TopologyDiagram({ topology }: { topology: SwarmTopology }) {
  const { layout, nodes, hub, sink } = topology;

  return (
    <div
      className="w-full overflow-x-auto rounded-lg border border-border bg-card p-5"
      role="img"
      aria-label={`${layout} topology diagram`}
    >
      <div className="flex justify-center min-w-fit">
        {layout === 'chain' && <LinearNodes nodes={nodes} />}
        {layout === 'cycle' && <LinearNodes nodes={nodes} repeats />}
        {layout === 'fan-out' && (
          <HubAndSpokes hub={hub ?? 'Task'} nodes={nodes} />
        )}
        {layout === 'fan-in' && (
          <HubAndSpokes nodes={nodes} sink={sink ?? 'Result'} />
        )}
        {layout === 'tree' && (
          <HubAndSpokes hub={hub ?? 'Director'} nodes={nodes} sink={sink} />
        )}
        {layout === 'grid' && <TopologyGrid nodes={nodes} />}
      </div>
    </div>
  );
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

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 border-b border-border last:border-b-0">
      <span className="text-xs text-muted-foreground flex-shrink-0">{label}</span>
      <span className="text-xs text-foreground text-right min-w-0">{children}</span>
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

export function SwarmDetailClient({ type }: { type: string }) {
  const architecture = getSwarmArchitecture(type);
  if (!architecture) return null;

  const Icon = swarmIcon(type);
  const runPayload = swarmRunPayload(type);
  const faqs = buildSwarmFaqs(type);
  const related = SWARM_ARCHITECTURES.filter(
    (a) => a.category === architecture.category && a.type !== type
  ).slice(0, 4);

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
                  {architecture.label}
                </h1>
                <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                  <code className="text-xs font-mono text-muted-foreground">
                    {type}
                  </code>
                  <CopyButton value={type} label="Copy swarm type" />
                  <span
                    className={`inline-flex items-center px-1.5 h-5 rounded-sm text-[10px] font-medium border ${
                      CATEGORY_TONE[architecture.category]
                    }`}
                  >
                    {CATEGORY_LABEL[architecture.category]}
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
              {architecture.description}
            </p>
          </section>

          {/* Two-column: topology + at a glance */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 sm:gap-6 mb-8">
            <section className="lg:col-span-3">
              <SectionTitle subtitle="How the agents are wired together — a structural view, not a performance benchmark.">
                Topology
              </SectionTitle>
              <TopologyDiagram topology={architecture.topology} />
            </section>

            <section className="lg:col-span-2">
              <SectionTitle>At a glance</SectionTitle>
              <div className="rounded-lg border border-border bg-card px-4">
                <InfoRow label="Category">
                  {CATEGORY_LABEL[architecture.category]}
                </InfoRow>
                <InfoRow label="swarm_type">
                  <code className="font-mono">{type}</code>
                </InfoRow>
                <InfoRow label="Endpoint">
                  <code className="font-mono">POST /v1/swarm/completions</code>
                </InfoRow>
                <InfoRow label="Agents">
                  {architecture.needsAgents === false ? 'Optional' : 'Required'}
                </InfoRow>
                <InfoRow label="Tuning parameters">
                  {architecture.parameters.length > 0 ? (
                    <span className="inline-flex flex-wrap gap-1 justify-end">
                      {architecture.parameters.map((p) => (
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
                  {architecture.docUrl ? (
                    <a
                      href={architecture.docUrl}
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
          </div>

          {/* Best for */}
          <section className="mb-8">
            <SectionTitle>Best for</SectionTitle>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {architecture.bestFor.map((item) => (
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

              <StepCard n={3} title={`Run a ${architecture.label} swarm`}>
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
                  title={`Run ${architecture.label}`}
                />
              </StepCard>
            </div>
          </section>

          {/* Related architectures */}
          {related.length > 0 && (
            <section className="mb-8">
              <SectionTitle
                subtitle={`Other ${CATEGORY_LABEL[
                  architecture.category
                ].toLowerCase()} architectures`}
              >
                Related swarm types
              </SectionTitle>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {related.map((a) => {
                  const RelIcon = swarmIcon(a.type);
                  return (
                    <Link
                      key={a.type}
                      href={swarmHref(a.type)}
                      className="group rounded-lg border border-border bg-card p-3 flex items-start gap-2.5 min-w-0 transition-colors hover:border-border-strong hover:bg-muted/40"
                    >
                      <div className="w-8 h-8 rounded-md bg-subtle border border-border flex items-center justify-center flex-shrink-0">
                        <RelIcon className="w-4 h-4 text-muted-foreground" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-foreground truncate">
                          {a.label}
                        </div>
                        <div className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                          {a.description}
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
