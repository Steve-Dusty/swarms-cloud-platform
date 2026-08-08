import type { Metadata } from 'next';
import { buildMetadata, pageBreadcrumbJsonLd } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';

export const metadata: Metadata = buildMetadata({
  title: 'Chat: Talk to Your Multi-Agent Team',
  description:
    'Build a custom roster of AI agents and hold an ongoing conversation with it. One agent chats with full memory; add more and every agent answers each turn.',
  path: '/chat',
  keywords: [
    'multi-agent chat',
    'chat with AI agents',
    'agent conversation',
    'talk to agents',
    'agent team chat',
    'conversational agents',
    'multi-agent conversation',
    'AI chat workspace',
  ],
});

export default function ChatLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <JsonLd data={pageBreadcrumbJsonLd('Chat', '/chat')} />
      {children}
    </>
  );
}
