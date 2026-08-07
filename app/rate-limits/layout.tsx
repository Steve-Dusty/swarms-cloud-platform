import type { Metadata } from 'next';
import { buildMetadata, pageBreadcrumbJsonLd } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';

export const metadata: Metadata = buildMetadata({
  title: 'Rate Limits — Live API Quota & Tier Monitoring',
  description:
    'Track your Swarms API rate limits in real time on the multi-agent orchestration platform. Per-minute, per-hour, and per-day windows with live usage bars, reset countdowns, tier details, and upgrade options.',
  path: '/rate-limits',
  keywords: [
    'API rate limits',
    'rate limit monitoring',
    'API quota',
    'requests per minute',
    'rate limit dashboard',
    'API throttling',
    '429 errors',
    'rate limit tiers',
    'API usage limits',
    'quota management',
    'agent API limits',
    'multi-agent rate limits',
  ],
});

export default function RateLimitsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <JsonLd data={pageBreadcrumbJsonLd('Rate Limits', '/rate-limits')} />
      {children}
    </>
  );
}
