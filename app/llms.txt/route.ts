import { buildLlmsTxt } from '@/lib/llms-txt';

/**
 * llms.txt (llmstxt.org): a machine-friendly markdown map of the platform
 * for AI agents. Genuinely public content — the deliberate exception to the
 * platform's `private, no-store` default, like /api/models/docs.
 */
export function GET() {
  return new Response(buildLlmsTxt(), {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
