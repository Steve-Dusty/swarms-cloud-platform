import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/seo';

export const metadata: Metadata = buildMetadata({
  title: 'Swarm Types — 17+ Multi-Agent Architectures',
  description:
    'Explore every multi-agent architecture supported by the Swarms API — Hierarchical Swarm, Sequential Workflow, Concurrent Workflow, Mixture of Agents, Council as a Judge, Debate with Judge, Multi-Agent Router, Auto Swarm Builder, and more.',
  path: '/swarms',
  keywords: [
    'multi-agent architectures',
    'swarm topologies',
    'HierarchicalSwarm',
    'SequentialWorkflow',
    'ConcurrentWorkflow',
    'MixtureOfAgents',
    'CouncilAsAJudge',
    'DebateWithJudge',
    'MultiAgentRouter',
    'AutoSwarmBuilder',
    'BatchedGridWorkflow',
    'MajorityVoting',
    'PlannerWorkerSwarm',
    'RoundRobin',
    'agent collaboration patterns',
    'multi-agent design patterns',
    'agent orchestration patterns',
    'swarm architecture comparison',
    'agent topology',
    'agent coordination strategies',
    'LLM ensemble',
    'agent teams',
    'AI agent workflows',
  ],
});

export default function SwarmsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Breadcrumb JSON-LD is emitted per page: the list page emits the two-level
  // trail and each swarm detail page emits its own three-level trail, so the
  // layout must not add one of its own.
  return <>{children}</>;
}
