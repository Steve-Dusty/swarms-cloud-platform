import { NextRequest, NextResponse } from 'next/server';
import SwarmsAPIClient from '@/lib/api/swarms-client';
import { resolveApiKeyContext } from '@/lib/api/server-api-key';
import { jsonErrorFromUnknown } from '@/lib/api/errors';

const NO_STORE = 'private, no-store';
const CACHE_TTL_MS = 90_000;

type CacheEntry = { data: unknown; expiresAt: number };
const cache = new Map<string, CacheEntry>();

/**
 * The upstream logs query takes no limit parameter, so under load it can hit
 * Postgres's statement timeout (code 57014), surfaced to us as a 500. Treat
 * 5xx/network failures as transient and retry once.
 */
function isTransientUpstreamError(error: unknown): boolean {
  const status = (error as { status?: number } | null)?.status;
  return status === undefined || status === 0 || status >= 500;
}

async function fetchLogsWithRetry(client: SwarmsAPIClient) {
  try {
    return await client.getSwarmLogs();
  } catch (error) {
    if (!isTransientUpstreamError(error)) throw error;
    await new Promise((resolve) => setTimeout(resolve, 500));
    return client.getSwarmLogs();
  }
}

export async function GET(request: NextRequest) {
  try {
    const { apiKey, userId } = await resolveApiKeyContext();
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            'No Swarms API key found. Sign in or create one in your Swarms account.',
        },
        { status: 401, headers: { 'Cache-Control': NO_STORE } },
      );
    }

    // Cached per user; resolveApiKeyContext already knows who this is.
    const cacheKey = userId ?? `_env_${apiKey.slice(-8)}`;

    const force = request.nextUrl.searchParams.get('refresh') === '1';
    const now = Date.now();
    const cached = cache.get(cacheKey);

    if (!force && cached && cached.expiresAt > now) {
      return NextResponse.json(cached.data, {
        headers: { 'X-Cache': 'HIT', 'Cache-Control': NO_STORE },
      });
    }

    const client = new SwarmsAPIClient(apiKey, process.env.SWARMS_API_BASE_URL);

    let data: unknown;
    try {
      data = await fetchLogsWithRetry(client);
    } catch (error) {
      // Upstream failed twice. If any earlier payload exists (even expired),
      // serve it stale — the dashboard degrades to slightly old data instead
      // of an error card.
      if (cached) {
        console.warn('[api/logs] upstream failed; serving stale cache', {
          message: error instanceof Error ? error.message : String(error),
        });
        return NextResponse.json(cached.data, {
          headers: { 'X-Cache': 'STALE', 'Cache-Control': NO_STORE },
        });
      }
      throw error;
    }

    cache.set(cacheKey, { data, expiresAt: now + CACHE_TTL_MS });

    return NextResponse.json(data, {
      headers: { 'X-Cache': 'MISS', 'Cache-Control': NO_STORE },
    });
  } catch (error) {
    return jsonErrorFromUnknown('api/logs', error);
  }
}
