/**
 * Types and pure presentation/SEO helpers for the swarm-architecture pages.
 *
 * There is deliberately no local copy of the architecture data here: names,
 * descriptions, categories, use cases, tuning parameters and documentation
 * links all come from `GET /v1/swarms/available` (`swarm_types_metadata`),
 * fetched with the signed-in user's API key, so the pages cannot drift from
 * what the platform actually supports. The list page reads it through
 * `/api/swarms`; the detail page fetches it server-side with `resolveApiKey`.
 *
 * This module reads no `process.env` and does no fetching, so it is safe to
 * import from client components and server components alike.
 */
import {
  ArrowRightLeft,
  Boxes,
  ClipboardList,
  Cpu,
  Gavel,
  GitBranch,
  Grid3x3,
  Layers,
  ListOrdered,
  MessageSquare,
  RotateCw,
  Route,
  Scale,
  Sparkles,
  Users,
  Vote,
  Workflow,
  type LucideIcon,
} from 'lucide-react';

/** Category buckets the API groups architectures into. */
export type SwarmCategory =
  | 'workflow'
  | 'collaboration'
  | 'routing'
  | 'judgment'
  | 'auto';

const CATEGORIES: readonly SwarmCategory[] = [
  'workflow',
  'collaboration',
  'routing',
  'judgment',
  'auto',
];

/**
 * One entry of `swarm_types_metadata`, mirrored field-for-field — renaming
 * fields here would just add another mapping to keep in sync.
 */
export interface SwarmTypeMetadata {
  /** Value to pass in the `swarm_type` field of a swarm request. */
  swarm_type: string;
  /** Human-readable display name. */
  name: string;
  /** What the architecture does and how it orchestrates its agents. */
  description: string;
  /** High-level grouping. Typed loosely because the API returns a plain string. */
  category: string;
  /** Representative use cases this architecture suits. */
  best_for: string[];
  /** Swarm-type specific SwarmSpec fields, beyond agents/task/max_loops. */
  parameters: string[];
  /** Documentation page, when the architecture has one. */
  documentation_url: string | null;
}

function isSwarmTypeMetadata(value: unknown): value is SwarmTypeMetadata {
  const v = value as Partial<SwarmTypeMetadata> | null;
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof v.swarm_type === 'string' &&
    typeof v.name === 'string' &&
    typeof v.description === 'string'
  );
}

function normalizeEntry(raw: SwarmTypeMetadata): SwarmTypeMetadata {
  return {
    swarm_type: raw.swarm_type,
    name: raw.name,
    description: raw.description,
    category: typeof raw.category === 'string' ? raw.category : 'auto',
    best_for: Array.isArray(raw.best_for) ? raw.best_for : [],
    parameters: Array.isArray(raw.parameters) ? raw.parameters : [],
    documentation_url: raw.documentation_url ?? null,
  };
}

/**
 * Coerce the `swarm_types_metadata` field of a `/v1/swarms/available`
 * response into a clean entry list. Shared by the list page (client, via
 * `/api/swarms`) and the detail page (server, direct upstream call).
 */
export function parseSwarmTypesMetadata(raw: unknown): SwarmTypeMetadata[] {
  return Array.isArray(raw)
    ? raw.filter(isSwarmTypeMetadata).map(normalizeEntry)
    : [];
}

/**
 * Other architectures in the same category, for the "related" section.
 * Takes the entry list so callers pass whatever the endpoint returned.
 */
export function relatedIn(
  entries: readonly SwarmTypeMetadata[],
  meta: SwarmTypeMetadata,
  limit = 4,
): SwarmTypeMetadata[] {
  return entries
    .filter(
      (entry) =>
        entry.category === meta.category &&
        entry.swarm_type !== meta.swarm_type,
    )
    .slice(0, limit);
}

// ---------------------------------------------------------------------------
// Presentation
// ---------------------------------------------------------------------------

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

export function swarmIcon(type: string): LucideIcon {
  return SWARM_ICONS[type] ?? Cpu;
}

/** Narrow the API's free-form category string to a known bucket. */
export function normalizeCategory(category: string): SwarmCategory {
  return (CATEGORIES as readonly string[]).includes(category)
    ? (category as SwarmCategory)
    : 'auto';
}

export const CATEGORY_LABEL: Record<SwarmCategory, string> = {
  collaboration: 'Collaboration',
  workflow: 'Workflow',
  routing: 'Routing',
  judgment: 'Judgment',
  auto: 'Auto',
};

/** Tailwind tone classes for category badges (shared by list + detail pages). */
export const CATEGORY_TONE: Record<SwarmCategory, string> = {
  collaboration: 'border-accent/30 bg-accent/10 text-accent',
  workflow: 'border-success/30 bg-success/10 text-success',
  routing: 'border-warning/30 bg-warning/10 text-warning',
  judgment: 'border-border-strong bg-muted text-foreground',
  auto: 'border-border-strong bg-subtle text-muted-foreground',
};

export function categoryLabel(category: string): string {
  return CATEGORY_LABEL[normalizeCategory(category)];
}

export function categoryTone(category: string): string {
  return CATEGORY_TONE[normalizeCategory(category)];
}

/** Detail-page path for a swarm type. */
export function swarmHref(type: string): string {
  return `/swarms/${encodeURIComponent(type)}`;
}

/**
 * swarm_type values known at build time, mirroring the SwarmSpec enum in the
 * OpenAPI spec. The live list comes from `GET /v1/swarms/available`; this
 * static set exists for build-time surfaces (sitemap, llms.txt) that cannot
 * authenticate against the API. A type the API adds later still renders at
 * /swarms/<type> — it just joins these listings on the next update here.
 */
export const KNOWN_SWARM_TYPES = [
  'AgentRearrange',
  'MixtureOfAgents',
  'SequentialWorkflow',
  'ConcurrentWorkflow',
  'GroupChat',
  'MultiAgentRouter',
  'HierarchicalSwarm',
  'MajorityVoting',
  'CouncilAsAJudge',
  'HeavySwarm',
  'BatchedGridWorkflow',
  'LLMCouncil',
  'DebateWithJudge',
  'RoundRobin',
  'PlannerWorkerSwarm',
  'auto',
] as const;

// ---------------------------------------------------------------------------
// SEO helpers
// ---------------------------------------------------------------------------

export function swarmSeoTitle(meta: SwarmTypeMetadata): string {
  return `${meta.name} — Multi-Agent Architecture, Quickstart & Code Examples`;
}

export function swarmSeoDescription(meta: SwarmTypeMetadata): string {
  return `${meta.description} Run ${meta.name} with the Swarms API — quickstart and code examples in cURL, Python, TypeScript, and Go.`;
}

export function swarmKeywords(meta: SwarmTypeMetadata): string[] {
  const { swarm_type: type, name } = meta;
  return Array.from(
    new Set([
      type,
      name,
      `${name} swarm`,
      `${type} swarm type`,
      `${name} architecture`,
      `${name} example`,
      `${name} API`,
      `how to use ${name}`,
      'multi-agent architecture',
      'swarm type',
      'agent orchestration',
      'Swarms API',
      `${categoryLabel(meta.category)} swarm`,
      ...meta.best_for,
    ]),
  );
}

// ---------------------------------------------------------------------------
// FAQ
// ---------------------------------------------------------------------------

export interface SwarmFaq {
  question: string;
  answer: string;
}

export function buildSwarmFaqs(meta: SwarmTypeMetadata): SwarmFaq[] {
  const { swarm_type: type, name } = meta;
  return [
    {
      question: `What is the ${name} swarm architecture?`,
      answer: meta.description,
    },
    {
      question: `How do I run ${name} with the Swarms API?`,
      answer: `POST to https://api.swarms.world/v1/swarm/completions with "swarm_type" set to "${type}", a task, and your agents. Authenticate with your SWARMS_API_KEY.`,
    },
    {
      question: `When should I use ${name}?`,
      answer: meta.best_for.length
        ? `${name} is best for: ${meta.best_for.join('; ')}.`
        : `${name} is one of the multi-agent architectures available on the Swarms API.`,
    },
    {
      question: 'How do I discover the available swarm types?',
      answer:
        'Send a GET request to https://api.swarms.world/v1/swarms/available with your API key to list every supported swarm_type along with its metadata.',
    },
  ];
}

// ---------------------------------------------------------------------------
// Quick-start request payload
// ---------------------------------------------------------------------------

/**
 * Two generic agents used in the example request. Deliberately not
 * architecture-specific — the point of the snippet is the request shape, and
 * anything tailored per swarm type would be another thing to keep in sync.
 */
const EXAMPLE_AGENTS = [
  {
    agent_name: 'Researcher',
    description: 'Gathers and summarizes source material.',
    system_prompt:
      'You are a meticulous researcher. Gather the relevant facts and summarize them clearly.',
    model_name: 'claude-haiku-4-5',
    max_loops: 1,
  },
  {
    agent_name: 'Analyst',
    description: 'Turns research into a recommendation.',
    system_prompt:
      'You are a sharp analyst. Turn the research you are given into a concrete recommendation.',
    model_name: 'gpt-5.5',
    max_loops: 1,
  },
];

const EXAMPLE_TASK =
  'Summarize the current state of the electric vehicle battery market and recommend where to focus next.';

/**
 * Example `POST /v1/swarm/completions` body for an architecture.
 *
 * Swarm-type specific fields are driven by `meta.parameters` as reported by
 * the API, so a new tuning parameter shows up here without a code change. Only
 * `rearrange_flow` gets a derived value, because it has to reference the agent
 * names in this very payload to be valid.
 */
export function swarmRunPayload(
  meta: SwarmTypeMetadata,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    name: `${meta.name} demo`,
    description: `An example ${meta.name} swarm.`,
    swarm_type: meta.swarm_type,
    task: EXAMPLE_TASK,
    agents: EXAMPLE_AGENTS,
    max_loops: 1,
  };

  if (meta.parameters.includes('rearrange_flow')) {
    payload.rearrange_flow = EXAMPLE_AGENTS.map((a) => a.agent_name).join(
      ' -> ',
    );
  }

  return payload;
}

/**
 * Parse a positive integer out of an `<input type="number">` value.
 *
 * `parseInt(v) || fallback` looks like a guard but is not one: `0` and `NaN`
 * are falsy so they take the fallback, while `-5` is truthy and passes
 * straight through. `min` on the input only governs validity styling and the
 * steppers, so a typed or pasted negative reaches the request — where a
 * non-positive `max_loops` runs zero iterations and is still billed the
 * per-agent fee.
 */
export function positiveInt(value: string, fallback: number): number {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n >= 1 ? n : fallback;
}

/**
 * Parse a 0..1 probability out of an `<input type="number">` value.
 *
 * `parseFloat(v) || fallback` is not a guard here: `0` is a legitimate value
 * and falsy, so it would silently become the fallback, while an out-of-range
 * `5` would pass through to the API.
 */
export function clamp01(value: string, fallback: number): number {
  // Number("") is 0, not NaN, so an empty field would otherwise read as a
  // deliberate 0 rather than "unset".
  if (value.trim() === "") return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(1, Math.max(0, n));
}
