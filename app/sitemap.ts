import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/seo';
import { modelHref } from '@/lib/models/catalog';
import { getSitemapModelIds } from '@/lib/models/server-catalog';
import { publicCatalogPages } from '@/lib/seo-pages';
import { KNOWN_SWARM_TYPES, swarmHref } from '@/lib/swarms/types';
import type { AppCategory } from '@/lib/apps-catalog';

/**
 * Stable per-deploy timestamp. Stamping `new Date()` per request told
 * crawlers that every URL changed on every crawl, which teaches them to
 * distrust the field entirely; app pages effectively change when the app
 * deploys, which is what a module-scope date captures.
 */
const DEPLOYED_AT = new Date();

type Freq = MetadataRoute.Sitemap[number]['changeFrequency'];

/**
 * Coarse per-category defaults instead of per-page hand tuning: Google
 * ignores `priority` and mostly ignores `changeFrequency`, so buckets are
 * all the signal there is to give — and one less list to maintain.
 */
const CATEGORY_DEFAULTS: Record<AppCategory, { changeFrequency: Freq; priority: number }> = {
  discover: { changeFrequency: 'weekly', priority: 0.9 },
  build: { changeFrequency: 'weekly', priority: 0.9 },
  operate: { changeFrequency: 'weekly', priority: 0.8 },
  catalog: { changeFrequency: 'weekly', priority: 0.8 },
  tools: { changeFrequency: 'monthly', priority: 0.7 },
  account: { changeFrequency: 'monthly', priority: 0.5 },
};

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Platform pages come from the apps catalog (crawl-blocked and unshipped
  // entries already filtered out), so a page added there appears here with
  // no extra step. The dashboard keeps top priority as the canonical entry.
  const catalogEntries = publicCatalogPages().map((page) => ({
    url: `${SITE.url}${page.href}`,
    lastModified: DEPLOYED_AT,
    ...CATEGORY_DEFAULTS[page.category],
    ...(page.href === '/' ? { priority: 1 } : {}),
  }));

  // Auth and legal pages are not "apps"; they live here as a small static
  // tail. Legal pages get no lastModified — their content predates any
  // deploy, and a fake fresh date is worse than none.
  const extraEntries: MetadataRoute.Sitemap = [
    {
      url: `${SITE.url}/login`,
      changeFrequency: 'yearly',
      priority: 0.4,
    },
    {
      url: `${SITE.url}/signup`,
      changeFrequency: 'yearly',
      priority: 0.5,
    },
    { url: `${SITE.url}/privacy`, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE.url}/terms`, changeFrequency: 'yearly', priority: 0.3 },
  ];

  // Each swarm architecture has its own documented page at /swarms/<type>.
  const swarmEntries = KNOWN_SWARM_TYPES.map((type) => ({
    url: `${SITE.url}${swarmHref(type)}`,
    lastModified: DEPLOYED_AT,
    changeFrequency: 'weekly' as const,
    priority: 0.7,
  }));

  const modelIds = await getSitemapModelIds();
  const modelEntries = modelIds.map((id) => ({
    url: `${SITE.url}${modelHref(id)}`,
    lastModified: DEPLOYED_AT,
    changeFrequency: 'weekly' as const,
    priority: 0.7,
  }));

  return [...catalogEntries, ...extraEntries, ...swarmEntries, ...modelEntries];
}
