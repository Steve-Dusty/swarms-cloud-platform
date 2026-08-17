import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/seo';
import { ROBOTS_DISALLOW } from '@/lib/seo-pages';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // Shared with the sitemap/llms.txt exclusion rule (lib/seo-pages.ts)
        // so a URL is never simultaneously disallowed and sitemapped.
        disallow: ROBOTS_DISALLOW,
      },
      {
        userAgent: '*',
        allow: '/llms.txt',
      },
    ],
    sitemap: `${SITE.url}/sitemap.xml`,
    host: SITE.url,
  };
}
