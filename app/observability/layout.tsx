import type { Metadata } from 'next';
import { buildMetadata, pageBreadcrumbJsonLd } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';

export const metadata: Metadata = buildMetadata({
  title: 'Observability — Monitor AI Agents in Production',
  description:
    'Monitor and manage AI agents in production on the Swarms multi-agent orchestration platform. Live dashboards for latency, error rates, request volume, success rate, and rate limits across every agent and swarm execution.',
  path: '/observability',
  keywords: [
    'observability',
    'multi-agent observability',
    'agent operations',
    'AI agent monitoring platform',
    'manage agents in production',
    'api monitoring',
    'latency',
    'error rate',
    'cache hit rate',
    'rate limits',
    'agent telemetry',
    'AI observability',
    'LLM observability',
    'agent monitoring',
    'AI ops',
    'LLMOps',
    'production AI monitoring',
    'AI performance dashboard',
  ],
});

export default function ObservabilityLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <JsonLd data={pageBreadcrumbJsonLd('Observability', '/observability')} />
      {children}
    </>
  );
}
