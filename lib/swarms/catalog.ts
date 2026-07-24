/**
 * Canonical catalog of every multi-agent swarm architecture (`swarm_type`)
 * supported by the Swarms API.
 *
 * This is the single source of truth the swarm architecture pages render from —
 * labels, descriptions, categories, best-for use cases, tuning parameters, a
 * topology descriptor for the diagram, and an example task used to generate the
 * multi-language code snippets. It intentionally contains only serializable data
 * and pure functions (no React, no icons, no server-only APIs) so it can be
 * imported safely from server components, client components, and the edge OG
 * route alike.
 *
 * The metadata mirrors what `GET /v1/swarms/available` returns, so the pages
 * stay consistent with the API. The list of types matches `get_args(SwarmType)`
 * in the Swarms framework.
 */

export type SwarmCategory =
  | 'workflow'
  | 'collaboration'
  | 'routing'
  | 'judgment'
  | 'auto';

/**
 * Layout primitive for the topology diagram. Each architecture maps to the
 * shape that best represents how its agents are wired together.
 */
export type SwarmTopologyLayout =
  | 'chain' // A -> B -> C
  | 'fan-out' // hub -> many
  | 'fan-in' // many -> sink
  | 'tree' // root over children
  | 'cycle' // agents take turns in a loop
  | 'grid'; // agents x tasks matrix

export interface SwarmTopology {
  layout: SwarmTopologyLayout;
  /** Main agent nodes, labelled for the diagram. */
  nodes: string[];
  /** Source/root node (fan-out source, tree root, router). */
  hub?: string;
  /** Terminal node that combines results (fan-in aggregator/judge). */
  sink?: string;
}

export interface SwarmArchitecture {
  /** The value to pass in the `swarm_type` field of a swarm request. */
  type: string;
  /** Human-readable display name. */
  label: string;
  /** What the architecture does and how it orchestrates its agents. */
  description: string;
  category: SwarmCategory;
  /** Representative use cases / workflow types this architecture suits. */
  bestFor: string[];
  /**
   * Swarm-type specific SwarmSpec fields that tune this architecture, beyond the
   * common ones (agents, task, max_loops). Empty for types with no extras.
   */
  parameters: string[];
  topology: SwarmTopology;
  /** Example task used in the generated quick-start code snippets. */
  exampleTask: string;
  /** Documentation page on docs.swarms.ai, if one exists. */
  docUrl?: string;
  /** Whether the architecture requires predefined agents (HeavySwarm can run agentless). */
  needsAgents?: boolean;
}

const DOC_BASE = 'https://docs.swarms.ai/docs/documentation/multi-agent';

export const SWARM_ARCHITECTURES: SwarmArchitecture[] = [
  {
    type: 'AgentRearrange',
    label: 'Agent Rearrange',
    description:
      'Runs agents according to an explicit flow you define with rearrange_flow, supporting sequential (->) and concurrent (,) steps so you can reorganize how agents pass work to one another.',
    category: 'routing',
    bestFor: [
      'Custom execution graphs mixing sequential and parallel stages',
      'Reorganizing a pipeline without changing the agents themselves',
      'Fine-grained control over which agents run when',
    ],
    parameters: ['rearrange_flow'],
    topology: { layout: 'chain', nodes: ['Agent A', 'Agent B', 'Agent C'] },
    exampleTask:
      'Draft, fact-check, and polish a short brief on renewable energy trends.',
    docUrl: `${DOC_BASE}/agent_rearrange`,
  },
  {
    type: 'MixtureOfAgents',
    label: 'Mixture of Agents',
    description:
      'Several specialist agents work on the task in parallel and an aggregator agent synthesizes their outputs into a single consolidated answer.',
    category: 'collaboration',
    bestFor: [
      'Complex tasks that benefit from multiple expert perspectives',
      'Combining domain specialists (e.g. legal + financial + technical)',
      'Improving answer quality by synthesizing parallel drafts',
    ],
    parameters: [],
    topology: {
      layout: 'fan-in',
      nodes: ['Legal expert', 'Financial expert', 'Technical expert'],
      sink: 'Aggregator',
    },
    exampleTask:
      'Assess the risks and opportunities of expanding a SaaS product into the EU market.',
    docUrl: `${DOC_BASE}/mixture_of_agents`,
  },
  {
    type: 'SequentialWorkflow',
    label: 'Sequential Workflow',
    description:
      "Executes agents one after another in a fixed order, passing each agent's output as the input to the next — a linear pipeline.",
    category: 'workflow',
    bestFor: [
      'Multi-stage pipelines where each step builds on the previous',
      'Deterministic, ordered processing (research -> draft -> edit)',
      'ETL-style transformations',
    ],
    parameters: [],
    topology: {
      layout: 'chain',
      nodes: ['Researcher', 'Analyst', 'Writer'],
    },
    exampleTask:
      'Research, analyze, and write a one-page market summary for electric vehicles.',
    docUrl: `${DOC_BASE}/sequential_workflow`,
  },
  {
    type: 'ConcurrentWorkflow',
    label: 'Concurrent Workflow',
    description:
      'Runs all agents in parallel on the same task and returns their outputs together, maximizing throughput when the steps are independent.',
    category: 'workflow',
    bestFor: [
      'Independent subtasks that do not depend on one another',
      'Fan-out processing for lower latency',
      'Gathering several independent analyses at once',
    ],
    parameters: [],
    topology: {
      layout: 'fan-out',
      hub: 'Task',
      nodes: ['Agent 1', 'Agent 2', 'Agent 3'],
    },
    exampleTask:
      'Summarize a company from three angles — product, financials, and competition.',
    docUrl: `${DOC_BASE}/concurrent_workflow`,
  },
  {
    type: 'GroupChat',
    label: 'Group Chat',
    description:
      'Agents hold a multi-turn conversation, responding to one another to collaboratively reason toward a shared conclusion.',
    category: 'collaboration',
    bestFor: [
      'Brainstorming and open-ended discussion',
      'Collaborative problem-solving that needs back-and-forth',
      'Simulating a panel or team meeting',
    ],
    parameters: [],
    topology: {
      layout: 'cycle',
      nodes: ['Agent 1', 'Agent 2', 'Agent 3'],
    },
    exampleTask:
      'Debate and agree on the top three features for a new note-taking app.',
    docUrl: `${DOC_BASE}/group_chat`,
  },
  {
    type: 'MultiAgentRouter',
    label: 'Multi-Agent Router',
    description:
      'A router agent inspects each task and dispatches it to the most appropriate specialist agent based on their capabilities.',
    category: 'routing',
    bestFor: [
      'Routing heterogeneous requests to the right specialist',
      'Exposing a single entry point over many domain agents',
      'Capability-based task dispatch',
    ],
    parameters: [],
    topology: {
      layout: 'fan-out',
      hub: 'Router',
      nodes: ['Billing agent', 'Support agent', 'Sales agent'],
    },
    exampleTask:
      'Route an incoming customer message to billing, technical support, or sales.',
    docUrl: `${DOC_BASE}/multi_agent_router`,
  },
  {
    type: 'AutoSwarmBuilder',
    label: 'Auto Swarm Builder',
    description:
      'A boss agent automatically designs and assembles a team of specialized agents for your task, so you do not have to define the agents yourself.',
    category: 'auto',
    bestFor: [
      'Getting started without hand-designing agents',
      'One-off tasks where the ideal team is unknown',
      'Rapid prototyping of a multi-agent solution',
    ],
    parameters: [],
    topology: {
      layout: 'tree',
      hub: 'Boss agent',
      nodes: ['Built agent 1', 'Built agent 2', 'Built agent 3'],
    },
    exampleTask:
      'Build a team to plan and outline a go-to-market strategy for a fintech app.',
    needsAgents: false,
  },
  {
    type: 'HierarchicalSwarm',
    label: 'Hierarchical Swarm',
    description:
      'A director agent decomposes the task, delegates sub-tasks to worker agents, and integrates their results, supporting multi-level delegation and escalation.',
    category: 'collaboration',
    bestFor: [
      'Large tasks that need decomposition and coordination',
      'Manager/worker patterns with oversight',
      'Workflows requiring delegation and result aggregation',
    ],
    parameters: ['director_model_name', 'director_settings'],
    topology: {
      layout: 'tree',
      hub: 'Director',
      nodes: ['Worker 1', 'Worker 2', 'Worker 3'],
    },
    exampleTask:
      'Coordinate research and drafting of a competitive analysis report.',
    docUrl: `${DOC_BASE}/hierarchical_swarm`,
  },
  {
    type: 'auto',
    label: 'Auto',
    description:
      'Lets the API automatically select the most suitable swarm architecture for the supplied task.',
    category: 'auto',
    bestFor: [
      'When you are unsure which architecture fits',
      'Letting the platform optimize orchestration for you',
      'General-purpose tasks',
    ],
    parameters: [],
    topology: {
      layout: 'fan-out',
      hub: 'Auto-select',
      nodes: ['Best-fit architecture'],
    },
    exampleTask: 'Analyze this dataset and recommend the top three actions.',
    needsAgents: false,
  },
  {
    type: 'MajorityVoting',
    label: 'Majority Voting',
    description:
      'Multiple agents independently answer the same question and the majority answer is selected, improving reliability.',
    category: 'judgment',
    bestFor: [
      'Reducing variance and hallucination through consensus',
      'Classification or decision tasks with a discrete answer',
      'Higher-confidence answers via agreement',
    ],
    parameters: [],
    topology: {
      layout: 'fan-in',
      nodes: ['Agent 1', 'Agent 2', 'Agent 3'],
      sink: 'Majority vote',
    },
    exampleTask:
      'Decide whether a customer review is positive, negative, or neutral.',
    docUrl: `${DOC_BASE}/majority_voting`,
  },
  {
    type: 'CouncilAsAJudge',
    label: 'Council as a Judge',
    description:
      'A council of agents evaluates and rates candidate answers across dimensions, with a judge model delivering the final ruling.',
    category: 'judgment',
    bestFor: [
      'Evaluating, scoring or grading outputs',
      'Quality assurance and review',
      'Multi-criteria assessment of responses',
    ],
    parameters: ['council_judge_model_name'],
    topology: {
      layout: 'fan-in',
      nodes: ['Accuracy', 'Clarity', 'Completeness'],
      sink: 'Judge',
    },
    exampleTask:
      'Evaluate a draft answer for accuracy, clarity, and completeness.',
  },
  {
    type: 'HeavySwarm',
    label: 'Heavy Swarm',
    description:
      'A high-capacity, structured pipeline (question -> research and analysis -> synthesis) with configurable variants for maximum coverage and depth on demanding tasks. Can run without predefined agents.',
    category: 'collaboration',
    bestFor: [
      'Deep, thorough analysis of complex questions',
      'Research-heavy tasks that need broad coverage',
      'When answer quality matters more than latency or cost',
    ],
    parameters: [
      'heavy_swarm_question_agent_model_name',
      'heavy_swarm_worker_model_name',
      'heavy_swarm_variant',
      'heavy_swarm_max_loops',
    ],
    topology: {
      layout: 'tree',
      hub: 'Question agent',
      nodes: ['Research', 'Analysis', 'Alternatives'],
      sink: 'Synthesis',
    },
    exampleTask:
      'Produce an in-depth analysis of the global semiconductor supply chain.',
    docUrl: `${DOC_BASE}/heavy_swarm`,
    needsAgents: false,
  },
  {
    type: 'BatchedGridWorkflow',
    label: 'Batched Grid Workflow',
    description:
      'Executes multiple tasks across multiple agents in a batched grid pattern, pairing tasks with agents for high-throughput batch processing.',
    category: 'workflow',
    bestFor: [
      'Running many tasks over a set of agents efficiently',
      'Batch or grid evaluation across combinations',
      'High-throughput bulk processing',
    ],
    parameters: ['tasks'],
    topology: {
      layout: 'grid',
      nodes: ['Agent 1', 'Agent 2'],
    },
    exampleTask:
      'Summarize each of several documents with a batch of summarizer agents.',
    docUrl: `${DOC_BASE}/batched_grid_workflow`,
  },
  {
    type: 'LLMCouncil',
    label: 'LLM Council',
    description:
      'A panel of LLM-backed agents deliberates on the task and a chairman agent synthesizes their responses into a consensus answer.',
    category: 'judgment',
    bestFor: [
      'Deliberative decision-making',
      'Synthesizing diverse model opinions',
      'High-stakes questions that benefit from a panel',
    ],
    parameters: ['chairman_model'],
    topology: {
      layout: 'fan-in',
      nodes: ['Council 1', 'Council 2', 'Council 3'],
      sink: 'Chairman',
    },
    exampleTask:
      'Recommend whether to build, buy, or partner for a new analytics capability.',
  },
  {
    type: 'DebateWithJudge',
    label: 'Debate with Judge',
    description:
      'Agents argue opposing positions across structured rounds while a judge agent weighs the arguments and decides the outcome.',
    category: 'judgment',
    bestFor: [
      'Exploring trade-offs from multiple sides',
      'Adversarial stress-testing of a position',
      'Decisions that benefit from argument and rebuttal',
    ],
    parameters: [],
    topology: {
      layout: 'fan-in',
      nodes: ['Debater (for)', 'Debater (against)'],
      sink: 'Judge',
    },
    exampleTask:
      'Debate whether a startup should raise venture capital or bootstrap.',
    docUrl: `${DOC_BASE}/debate_with_judge`,
  },
  {
    type: 'RoundRobin',
    label: 'Round Robin',
    description:
      'Agents take turns in a fixed rotation, cycling through the roster so the work is shared evenly across loops.',
    category: 'workflow',
    bestFor: [
      'Evenly distributing turns across agents',
      'Cyclical processing where each agent contributes in order',
      'Simple, fair task rotation',
    ],
    parameters: [],
    topology: {
      layout: 'cycle',
      nodes: ['Agent 1', 'Agent 2', 'Agent 3'],
    },
    exampleTask:
      'Iteratively refine a product tagline, one improvement per agent per turn.',
    docUrl: `${DOC_BASE}/round_robin`,
  },
  {
    type: 'PlannerWorkerSwarm',
    label: 'Planner / Worker Swarm',
    description:
      'Separates planning from execution: planner agents break the task into sub-tasks that worker agents pull from a shared queue and execute.',
    category: 'collaboration',
    bestFor: [
      'Tasks that benefit from explicit planning before execution',
      'Decoupling decomposition from the work itself',
      'Queue-based parallel execution of sub-tasks',
    ],
    parameters: [],
    topology: {
      layout: 'tree',
      hub: 'Planner',
      nodes: ['Worker 1', 'Worker 2', 'Worker 3'],
    },
    exampleTask:
      'Plan and execute the steps to migrate a blog to a new static site generator.',
  },
];

/** Category display labels for badges/headings. */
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

const BY_TYPE: Record<string, SwarmArchitecture> = Object.fromEntries(
  SWARM_ARCHITECTURES.map((a) => [a.type, a])
);

/** All swarm type identifiers, in catalog order. */
export const ALL_SWARM_TYPES: string[] = SWARM_ARCHITECTURES.map((a) => a.type);

export function getSwarmArchitecture(
  type: string
): SwarmArchitecture | undefined {
  return BY_TYPE[type];
}

/** Detail-page path for a swarm type. */
export function swarmHref(type: string): string {
  return `/swarms/${encodeURIComponent(type)}`;
}

// ---------------------------------------------------------------------------
// SEO helpers
// ---------------------------------------------------------------------------

export function swarmSeoTitle(type: string): string {
  const a = getSwarmArchitecture(type);
  const label = a?.label ?? type;
  return `${label} — Multi-Agent Architecture, Quickstart & Code Examples`;
}

export function swarmSeoDescription(type: string): string {
  const a = getSwarmArchitecture(type);
  if (a) {
    return `${a.description} Run ${a.label} with the Swarms API — quickstart and code examples in cURL, Python, TypeScript, and Go.`;
  }
  return `Run the ${type} multi-agent architecture with the Swarms API — description, quickstart, and code examples.`;
}

export function swarmKeywords(type: string): string[] {
  const a = getSwarmArchitecture(type);
  const label = a?.label ?? type;
  const base = [
    type,
    label,
    `${label} swarm`,
    `${type} swarm type`,
    `${label} architecture`,
    `${label} example`,
    `${label} API`,
    `how to use ${label}`,
    'multi-agent architecture',
    'swarm type',
    'agent orchestration',
    'Swarms API',
  ];
  if (a) base.push(`${CATEGORY_LABEL[a.category]} swarm`, ...a.bestFor);
  return Array.from(new Set(base));
}

export interface SwarmFaq {
  question: string;
  answer: string;
}

export function buildSwarmFaqs(type: string): SwarmFaq[] {
  const a = getSwarmArchitecture(type);
  const label = a?.label ?? type;
  const faqs: SwarmFaq[] = [
    {
      question: `What is the ${label} swarm architecture?`,
      answer:
        a?.description ??
        `${label} is a multi-agent architecture supported by the Swarms API.`,
    },
    {
      question: `How do I run ${label} with the Swarms API?`,
      answer: `POST to https://api.swarms.world/v1/swarm/completions with "swarm_type" set to "${type}", a task, and your agents. Authenticate with your SWARMS_API_KEY.`,
    },
    {
      question: `When should I use ${label}?`,
      answer: a?.bestFor?.length
        ? `${label} is best for: ${a.bestFor.join('; ')}.`
        : `${label} is one of the multi-agent architectures available on the Swarms API.`,
    },
    {
      question: `How do I discover the available swarm types?`,
      answer:
        'Send a GET request to https://api.swarms.world/v1/swarms/available with your API key to list every supported swarm_type.',
    },
  ];
  return faqs;
}

// ---------------------------------------------------------------------------
// Example payloads for the quick-start snippets
// ---------------------------------------------------------------------------

interface AgentExample {
  agent_name: string;
  description: string;
  system_prompt: string;
  model_name: string;
  max_loops: number;
}

const DEFAULT_MODEL = 'gpt-4.1';

function exampleAgents(a: SwarmArchitecture): AgentExample[] {
  return a.topology.nodes.slice(0, 3).map((role) => ({
    agent_name: role,
    description: `${role} for the ${a.label} swarm.`,
    system_prompt: `You are ${role}. Contribute your part to the shared task.`,
    model_name: DEFAULT_MODEL,
    max_loops: 1,
  }));
}

/**
 * Example request body for POST /v1/swarm/completions demonstrating this
 * architecture. Includes the type-specific parameters where relevant so the
 * snippet is realistic and runnable.
 */
export function swarmRunPayload(type: string): Record<string, unknown> {
  const a = getSwarmArchitecture(type);
  if (!a) {
    return { name: `${type} demo`, swarm_type: type, task: 'Your task here.' };
  }

  const payload: Record<string, unknown> = {
    name: `${a.label} demo`,
    description: `An example ${a.label} swarm.`,
    swarm_type: a.type,
    task: a.exampleTask,
    agents: exampleAgents(a),
    max_loops: 1,
  };

  // Type-specific extras, mirroring the SwarmSpec fields for each architecture.
  if (a.type === 'AgentRearrange') {
    payload.rearrange_flow = a.topology.nodes.join(' -> ');
  }
  if (a.type === 'HierarchicalSwarm') {
    payload.director_model_name = 'gpt-5.4';
  }
  if (a.type === 'CouncilAsAJudge') {
    payload.council_judge_model_name = 'gpt-5.4';
  }
  if (a.type === 'LLMCouncil') {
    payload.chairman_model = 'gpt-5.1';
  }
  if (a.type === 'HeavySwarm') {
    payload.heavy_swarm_variant = 'default';
  }
  if (a.type === 'BatchedGridWorkflow') {
    // Grid workflows run a list of tasks rather than a single task.
    delete payload.task;
    payload.tasks = [
      a.exampleTask,
      'Summarize the key risks in the same document.',
    ];
  }

  return payload;
}
