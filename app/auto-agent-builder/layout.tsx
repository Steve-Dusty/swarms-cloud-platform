import type { Metadata } from 'next';
import { buildMetadata, pageBreadcrumbJsonLd } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';

export const metadata: Metadata = buildMetadata({
  title: 'Auto Agent Builder: Generate Agent Teams From a Task',
  description:
    'Describe a task and let a builder agent design the team for you. Get ready-to-run agent configurations — names, prompts, and models — you can send straight to the swarm endpoints.',
  path: '/auto-agent-builder',
  keywords: [
    'auto agent builder',
    'generate agents',
    'agent generator',
    'AI agent team',
    'agent roster',
    'auto-generate system prompts',
    'multi-agent design',
    'agent configurations',
    'build agents from task',
    'no-code agent creation',
    'multi-agent team generator',
    'agent roster generator',
    'auto-generate agent teams',
  ],
});

export default function AutoAgentBuilderLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <JsonLd
        data={pageBreadcrumbJsonLd('Auto Agent Builder', '/auto-agent-builder')}
      />
      {children}
    </>
  );
}
