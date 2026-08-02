import { NextRequest, NextResponse } from 'next/server';
import SwarmsAPIClient from '@/lib/api/swarms-client';
import { resolveApiAuth } from '@/lib/api/server-api-key';
import { jsonErrorFromUnknown } from '@/lib/api/errors';
import {
  extractLogsArray,
  normalizeLogEntry,
  sortLogsNewestFirst,
  toDashboardLogEntry,
  type DashboardLogEntry,
} from '@/lib/api/log-normalize';
import { normalizeConfigsPayload } from '@/lib/api/agent-configs';
import type { AgentConfig } from '@/types/agent';
import type {
  CreditBalanceResponse,
  MetricsSummaryResponse,
  RateLimitsResponse,
} from '@/types/api';

/**
 * Everything the dashboard needs, in one request.
 *
 * The page used to mount five hooks against five routes, and each route
 * independently resolved the caller (`auth.getUser()` + a keys query + a
 * second `auth.getUser()`) before its upstream call — so a single dashboard
 * load paid that round trip fifteen times over, serially within each route.
 * Here the caller is resolved once and the five upstream calls run
 * concurrently.
 *
 * Sections fail independently: one upstream error leaves that section null
 * with a message in `errors`, and the rest of the dashboard still renders.
 */

const NO_STORE = 'private, no-store';
const CACHE_TTL_MS = 20_000;

// A brand-new account has no upstream credits record yet, so the Swarms API
// answers with 404. That is an empty state, not a failure — mirrors the
// behavior of `app/api/credits/route.ts`.
const EMPTY_CREDIT_BALANCE: CreditBalanceResponse = {
  credit: 0,
  free_credit: 0,
  referral_credits: 0,
  total_credits: 0,
};

export type DashboardSection =
  | 'rateLimits'
  | 'configs'
  | 'logs'
  | 'credits'
  | 'summary';

export type DashboardPayload = {
  rateLimits: RateLimitsResponse | null;
  configs: AgentConfig[];
  logs: DashboardLogEntry[];
  /** Upstream's own count when it reports one, else the number of entries. */
  logCount: number | null;
  credits: CreditBalanceResponse | null;
  summary: MetricsSummaryResponse | null;
  errors: Record<DashboardSection, string | null>;
};

type CacheEntry = { data: DashboardPayload; expiresAt: number };
const cache = new Map<string, CacheEntry>();

function messageFor(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export async function GET(request: NextRequest) {
  try {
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

    const { apiKey, cacheKey } = auth;

    const force = request.nextUrl.searchParams.get('refresh') === '1';
    const now = Date.now();
    const cached = cache.get(cacheKey);

    if (!force && cached && cached.expiresAt > now) {
      return NextResponse.json(cached.data, {
        headers: { 'X-Cache': 'HIT', 'Cache-Control': NO_STORE },
      });
    }

    const client = new SwarmsAPIClient(apiKey, process.env.SWARMS_API_BASE_URL);

    const [rateLimits, configs, logs, credits, summary] =
      await Promise.allSettled([
        client.getRateLimits(),
        client.listAgentConfigs(),
        client.getSwarmLogs(),
        client.getCredits(),
        client.getMetricsSummary(),
      ]);

    const errors: Record<DashboardSection, string | null> = {
      rateLimits: null,
      configs: null,
      logs: null,
      credits: null,
      summary: null,
    };

    if (rateLimits.status === 'rejected') {
      errors.rateLimits = messageFor(
        rateLimits.reason,
        'Failed to fetch rate limits',
      );
    }
    if (configs.status === 'rejected') {
      errors.configs = messageFor(
        configs.reason,
        'Failed to load agent configurations',
      );
    }
    if (logs.status === 'rejected') {
      errors.logs = messageFor(logs.reason, 'Failed to load swarm logs');
    }
    if (summary.status === 'rejected') {
      errors.summary = messageFor(
        summary.reason,
        'Failed to fetch metrics summary',
      );
    }

    let creditBalance: CreditBalanceResponse | null = null;
    if (credits.status === 'fulfilled') {
      creditBalance = credits.value;
    } else if (
      (credits.reason as { status?: number } | null)?.status === 404
    ) {
      creditBalance = EMPTY_CREDIT_BALANCE;
    } else {
      errors.credits = messageFor(
        credits.reason,
        'Failed to fetch credit balance',
      );
    }

    let logEntries: DashboardLogEntry[] = [];
    let logCount: number | null = null;
    if (logs.status === 'fulfilled') {
      const payload = logs.value;
      const entries = extractLogsArray(payload?.logs ?? payload).map(
        normalizeLogEntry,
      );
      sortLogsNewestFirst(entries);
      logEntries = entries.map(toDashboardLogEntry);
      logCount =
        typeof payload?.count === 'number' ? payload.count : entries.length;
    }

    const data: DashboardPayload = {
      rateLimits: rateLimits.status === 'fulfilled' ? rateLimits.value : null,
      configs:
        configs.status === 'fulfilled'
          ? normalizeConfigsPayload(configs.value)
          : [],
      logs: logEntries,
      logCount,
      credits: creditBalance,
      summary:
        summary.status === 'fulfilled'
          ? (summary.value as MetricsSummaryResponse)
          : null,
      errors,
    };

    cache.set(cacheKey, { data, expiresAt: now + CACHE_TTL_MS });

    return NextResponse.json(data, {
      headers: { 'X-Cache': 'MISS', 'Cache-Control': NO_STORE },
    });
  } catch (error) {
    return jsonErrorFromUnknown('api/dashboard', error);
  }
}
