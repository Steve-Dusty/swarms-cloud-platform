/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
  // Browsers request /favicon.ico directly without consulting <link rel="icon">,
  // so point that legacy URL at our SVG icon to silence the production 404.
  async redirects() {
    return [
      {
        source: '/favicon.ico',
        destination: '/swarms-logo.svg',
        permanent: false,
      },
      // /observability was in the sitemap at weekly/0.6, so the URL is
      // indexed and bookmarked. /history is the closest real surface for
      // "what happened recently", which is what people went there for.
      {
        source: '/observability',
        destination: '/history',
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          {
            key: 'Permissions-Policy',
            value:
              'camera=(), microphone=(), geolocation=(), interest-cohort=()',
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
