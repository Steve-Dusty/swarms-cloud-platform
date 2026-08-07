import type { Metadata } from 'next';
import { buildMetadata, pageBreadcrumbJsonLd } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';

export const metadata: Metadata = buildMetadata({
  title: 'Token Usage — Track AI Agent Tokens & Cost Over Time',
  description:
    'Charts of input and output tokens and cost across every completion on the Swarms multi-agent management platform — by day, week, or month, grouped by agent or API key, with filters, a table view, and CSV export.',
  path: '/token-usage',
  keywords: [
    'token usage analytics',
    'AI token tracking',
    'LLM cost tracking',
    'token consumption dashboard',
    'input output tokens',
    'AI spend management',
    'cost per agent',
    'token usage by API key',
    'usage analytics export',
    'multi-agent cost analytics',
    'AI cost observability',
  ],
});

export default function TokenUsageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <JsonLd data={pageBreadcrumbJsonLd('Token Usage', '/token-usage')} />
      {children}
    </>
  );
}
