import {
  APPS,
  APPS_DIRECTORY_ENTRY,
  type AppEntry,
} from '@/lib/apps-catalog';

/**
 * Crawl-blocked path prefixes — the single source for robots.ts, and the
 * exclusion rule for every public page listing (sitemap, llms.txt). A URL
 * that robots disallows must never appear in the sitemap: that mixed signal
 * earns Search Console warnings.
 */
export const ROBOTS_DISALLOW = ['/api/', '/settings', '/api-keys', '/auth/'];

function isDisallowed(href: string): boolean {
  return ROBOTS_DISALLOW.some((rule) =>
    rule.endsWith('/') ? href.startsWith(rule) : href === rule,
  );
}

/**
 * Every catalog page that belongs in public listings: not crawl-blocked and
 * actually shipped (a 'soon' placeholder has nothing for a crawler or an
 * agent to use). Adding a page to lib/apps-catalog.ts automatically surfaces
 * it in the sitemap and llms.txt through this function.
 */
export function publicCatalogPages(): AppEntry[] {
  return [...APPS, APPS_DIRECTORY_ENTRY].filter(
    (p) => !isDisallowed(p.href) && p.status !== 'soon',
  );
}
