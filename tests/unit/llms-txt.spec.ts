import { test, expect } from '@playwright/test';

import { buildLlmsTxt } from '../../lib/llms-txt';
import { publicCatalogPages, ROBOTS_DISALLOW } from '../../lib/seo-pages';
import { KNOWN_SWARM_TYPES } from '../../lib/swarms/types';

// Pure-function tests — no dev server. Run with `pnpm test:unit`.

test.describe('publicCatalogPages', () => {
  test('never lists a crawl-blocked path', () => {
    const hrefs = publicCatalogPages().map((p) => p.href);
    for (const href of hrefs) {
      for (const rule of ROBOTS_DISALLOW) {
        const blocked = rule.endsWith('/')
          ? href.startsWith(rule)
          : href === rule;
        expect(blocked, `${href} is robots-disallowed by ${rule}`).toBe(false);
      }
    }
  });

  test('includes the pages the old hardcoded sitemap dropped', () => {
    const hrefs = publicCatalogPages().map((p) => p.href);
    for (const href of ['/batch', '/compare', '/chat', '/']) {
      expect(hrefs).toContain(href);
    }
  });
});

test.describe('buildLlmsTxt', () => {
  const txt = buildLlmsTxt();

  test('lists every public catalog page', () => {
    for (const page of publicCatalogPages()) {
      expect(txt).toContain(`${page.href})`);
      expect(txt).toContain(`[${page.label}]`);
    }
  });

  test('never mentions crawl-blocked paths as links', () => {
    expect(txt).not.toContain('(/settings)');
    expect(txt).not.toContain('/auth/');
  });

  test('links every known swarm architecture', () => {
    for (const type of KNOWN_SWARM_TYPES) {
      expect(txt).toContain(`/swarms/${encodeURIComponent(type)}`);
    }
  });

  test('carries pricing and API pointers', () => {
    expect(txt).toContain('$19.99');
    expect(txt).toContain('$99.99');
    expect(txt).toContain('https://docs.swarms.ai/llms.txt');
    expect(txt).toContain('https://api.swarms.world/openapi.json');
  });

  test('is markdown with a single H1', () => {
    const h1s = txt.split('\n').filter((l) => /^# /.test(l));
    expect(h1s.length).toBe(1);
  });
});
