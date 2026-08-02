import { NextRequest, NextResponse } from 'next/server';
import { SwarmsAPIClient } from '@/lib/api/swarms-client';
import { resolveApiAuth } from '@/lib/api/server-api-key';
import { jsonErrorFromUnknown } from '@/lib/api/errors';

const NO_STORE = 'private, no-store';
const CACHE_TTL_MS = 120_000;

type CacheEntry = { data: unknown; expiresAt: number };
const cache = new Map<string, CacheEntry>();

export async function GET(request: NextRequest) {
  const auth = await resolveApiAuth();

  if (!auth) {
    return NextResponse.json(
      {
        error:
          'No Swarms API key found. Sign in or create one in your Swarms account.',
      },
      { status: 401, headers: { 'Cache-Control': NO_STORE } },
    );
  }

  try {
    const { apiKey, cacheKey } = auth;

    const force = request.nextUrl.searchParams.get('refresh') === '1';
    const now = Date.now();
    const cached = cache.get(cacheKey);

    if (!force && cached && cached.expiresAt > now) {
      return NextResponse.json(cached.data, {
        headers: { 'X-Cache': 'HIT', 'Cache-Control': NO_STORE },
      });
    }

    const client = new SwarmsAPIClient(
      apiKey,
      process.env.SWARMS_API_BASE_URL,
    );

    const configs = await client.listAgentConfigs();

    cache.set(cacheKey, { data: configs, expiresAt: now + CACHE_TTL_MS });

    return NextResponse.json(configs, {
      headers: { 'X-Cache': 'MISS', 'Cache-Control': NO_STORE },
    });
  } catch (error) {
    return jsonErrorFromUnknown('api/agents/list', error);
  }
}
