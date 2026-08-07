import { ImageResponse } from 'next/og';
import { NextRequest } from 'next/server';
import { SITE } from '@/lib/seo';

// public/swarms-logo.svg inlined as a data URI — the OG renderer (satori)
// can't reach the filesystem in every deploy target, and fetching our own
// origin would race the deployment.
const LOGO_SVG = `<svg width="180" height="180" viewBox="0 0 180 180" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M90 2.5C138.325 2.5 177.5 41.6751 177.5 90C177.5 138.325 138.325 177.5 90 177.5C41.6751 177.5 2.5 138.325 2.5 90C2.5 41.6751 41.6751 2.5 90 2.5Z" stroke="#EE0712" stroke-width="5"/>
<path d="M78.1054 27.3887L90.0738 48.231L78.1054 69.0734H54.1685L42.2 48.231L54.1685 27.3887L78.1054 27.3887Z" fill="#F5070C"/>
<path d="M78.1054 111.367L90.0738 132.209L78.1054 153.052H54.1685L42.2 132.209L54.1685 111.367H78.1054Z" fill="#F5070C"/>
<path d="M54.1664 69.4016L66.1349 90.2439L54.1664 111.086H30.2296L18.2611 90.2439L30.2296 69.4016H54.1664Z" fill="#F5070C"/>
<path d="M126.168 27.3887L138.137 48.231L126.168 69.0734H102.232L90.2631 48.231L102.232 27.3887L126.168 27.3887Z" fill="#F5070C"/>
<path d="M126.168 111.367L138.137 132.209L126.168 153.052H102.232L90.2631 132.209L102.232 111.367H126.168Z" fill="#F5070C"/>
<path d="M102.23 69.4016L114.198 90.2439L102.23 111.086H78.2927L66.3242 90.2439L78.2927 69.4016H102.23Z" fill="#F5070C"/>
<path d="M150.293 69.4016L162.261 90.2439L150.293 111.086H126.356L114.387 90.2439L126.356 69.4016H150.293Z" fill="#F5070C"/>
</svg>`;

const LOGO_DATA_URI = `data:image/svg+xml,${encodeURIComponent(LOGO_SVG)}`;

const clamp = (value: string, max: number) =>
  value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const title = clamp(searchParams.get('title')?.trim() || SITE.name, 90);
  const subtitle = clamp(
    searchParams.get('subtitle')?.trim() || SITE.shortDescription,
    170
  );
  const eyebrow = clamp(
    searchParams.get('eyebrow')?.trim() ||
      'Multi-Agent Orchestration Platform',
    60
  );

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '56px 64px',
          backgroundColor: '#1f1f22',
          backgroundImage:
            'radial-gradient(circle at 82% 8%, rgba(238, 7, 18, 0.16), transparent 52%), linear-gradient(135deg, #232327 0%, #1a1a1d 60%, #161618 100%)',
          fontFamily: 'sans-serif',
        }}
      >
        {/* Top-left: logo + wordmark */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={LOGO_DATA_URI}
            width={72}
            height={72}
            alt=""
            style={{ width: 72, height: 72 }}
          />
          <div
            style={{
              display: 'flex',
              fontSize: 34,
              fontWeight: 700,
              color: '#f4f4f5',
              letterSpacing: '-0.02em',
            }}
          >
            {SITE.name}
          </div>
        </div>

        {/* Middle: eyebrow + title + subtitle */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 18,
            maxWidth: 1020,
          }}
        >
          <div
            style={{
              display: 'flex',
              fontSize: 22,
              fontWeight: 600,
              color: '#EE0712',
              textTransform: 'uppercase',
              letterSpacing: '0.18em',
            }}
          >
            {eyebrow}
          </div>
          <div
            style={{
              display: 'flex',
              fontSize: title.length > 48 ? 54 : 66,
              fontWeight: 700,
              color: '#fafafa',
              lineHeight: 1.12,
              letterSpacing: '-0.025em',
            }}
          >
            {title}
          </div>
          <div
            style={{
              display: 'flex',
              fontSize: 26,
              color: '#a1a1aa',
              lineHeight: 1.4,
            }}
          >
            {subtitle}
          </div>
        </div>

        {/* Bottom: domain + accent rule */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 24,
          }}
        >
          <div
            style={{
              display: 'flex',
              fontSize: 22,
              color: '#71717a',
            }}
          >
            {SITE.url.replace(/^https?:\/\//, '')}
          </div>
          <div
            style={{
              display: 'flex',
              width: '100%',
              height: 6,
              backgroundImage:
                'linear-gradient(90deg, #EE0712 0%, #EE0712 34%, #3f3f46 34%, #3f3f46 100%)',
            }}
          />
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: {
        'Cache-Control':
          'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800',
      },
    }
  );
}
