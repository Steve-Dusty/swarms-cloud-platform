import { SITE } from '@/lib/seo';
import { APP_CATEGORIES, type AppCategory } from '@/lib/apps-catalog';
import { publicCatalogPages } from '@/lib/seo-pages';
import { KNOWN_SWARM_TYPES, swarmHref } from '@/lib/swarms/types';
import { PLANS } from '@/lib/billing/plans';

const CATEGORY_ORDER: AppCategory[] = [
  'discover',
  'operate',
  'build',
  'catalog',
  'tools',
  'account',
];

/**
 * The /llms.txt payload (llmstxt.org): a markdown map of the platform for AI
 * agents. Generated from the same catalogs that drive the apps directory,
 * nav search, and sitemap, so it cannot drift from what actually ships.
 */
export function buildLlmsTxt(): string {
  const pages = publicCatalogPages();
  const plans = PLANS.map(
    (p) => `${p.label} (${p.priceLabel}${p.interval})`,
  ).join(', ');

  const lines: string[] = [
    `# ${SITE.name}`,
    '',
    `> ${SITE.name} is the web console for the Swarms API — build, run, compare, and monitor single agents and multi-agent swarms. The API itself lives at https://api.swarms.world; this site is the dashboard, playground, and billing surface in front of it.`,
    '',
    'Key facts:',
    '',
    `- Sign-in is required for account surfaces; most pages are crawlable shells with public metadata.`,
    `- API keys are created at ${SITE.url}/api-keys (sign-in required).`,
    `- Plans: Free, ${plans} — details at ${SITE.url}/pricing.`,
    '- Premium-only surfaces (need Pro or Premium): Workflow Builder, Auto Agent Builder, Batch runs.',
    '',
  ];

  for (const category of CATEGORY_ORDER) {
    const inCategory = pages.filter((p) => p.category === category);
    if (!inCategory.length) continue;
    lines.push(`## ${APP_CATEGORIES[category].label}`);
    lines.push('');
    for (const page of inCategory) {
      lines.push(`- [${page.label}](${SITE.url}${page.href}): ${page.description}`);
    }
    lines.push('');
  }

  lines.push('## Swarm architectures');
  lines.push('');
  lines.push(
    'Each multi-agent architecture is documented at its own page, including request parameters and FAQ:',
  );
  lines.push('');
  for (const type of KNOWN_SWARM_TYPES) {
    lines.push(`- [${type}](${SITE.url}${swarmHref(type)})`);
  }
  lines.push('');

  lines.push('## API documentation');
  lines.push('');
  lines.push('- [Swarms API docs for LLMs](https://docs.swarms.ai/llms.txt)');
  lines.push('- [OpenAPI spec](https://api.swarms.world/openapi.json)');
  lines.push('- [Swarms API documentation](https://docs.swarms.ai)');
  lines.push('');

  return lines.join('\n');
}
