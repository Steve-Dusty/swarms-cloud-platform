// Server-side only — import from server components, route handlers, or
// sitemap/metadata code. Never import into client components: it reads
// process.env.SWARMS_API_KEY.
import type { SwarmTypeMetadata } from '@/lib/swarms/types';

const CACHE_TTL_MS = 10 * 60 * 60 * 1000; // match /api/swarms cache

let cached: { entries: SwarmTypeMetadata[]; expiresAt: number } | null = null;

function isMetadata(value: unknown): value is SwarmTypeMetadata {
  const v = value as Partial<SwarmTypeMetadata> | null;
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof v.swarm_type === 'string' &&
    typeof v.name === 'string' &&
    typeof v.description === 'string'
  );
}

/** Coerce one raw entry into a fully-populated metadata object. */
function normalize(raw: SwarmTypeMetadata): SwarmTypeMetadata {
  return {
    swarm_type: raw.swarm_type,
    name: raw.name,
    description: raw.description,
    category: typeof raw.category === 'string' ? raw.category : 'auto',
    best_for: Array.isArray(raw.best_for) ? raw.best_for : [],
    parameters: Array.isArray(raw.parameters) ? raw.parameters : [],
    documentation_url: raw.documentation_url ?? null,
  };
}

/**
 * Fetch swarm-type metadata server-side using the system API key only.
 * Never touches cookies/auth so callers stay statically renderable.
 * Returns [] when no key is configured or the upstream call fails.
 */
export async function getSwarmTypes(): Promise<SwarmTypeMetadata[]> {
  const now = Date.now();
  if (cached && cached.expiresAt > now) return cached.entries;

  const apiKey = process.env.SWARMS_API_KEY;
  if (!apiKey) return [];

  const baseURL = process.env.SWARMS_API_BASE_URL || 'https://api.swarms.world';

  // One retry for transient upstream failures, matching lib/models/server-catalog.ts,
  // so a single hiccup doesn't silently empty the architecture pages.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`${baseURL}/v1/swarms/available`, {
        method: 'GET',
        headers: { 'x-api-key': apiKey },
        next: { revalidate: 36000 },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          swarm_types_metadata?: unknown;
        };
        const raw = data?.swarm_types_metadata;
        const entries = Array.isArray(raw)
          ? raw.filter(isMetadata).map(normalize)
          : [];
        cached = { entries, expiresAt: now + CACHE_TTL_MS };
        return entries;
      }
    } catch {
      // fall through to retry / empty result
    }
    if (attempt === 0) {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  return [];
}

/** Metadata for a single swarm type, or null when it is not a supported type. */
export async function getSwarmType(
  type: string
): Promise<SwarmTypeMetadata | null> {
  const entries = await getSwarmTypes();
  return entries.find((entry) => entry.swarm_type === type) ?? null;
}

/**
 * Other architectures in the same category, for the "related" section.
 * Returns [] when the catalog is unavailable.
 */
export async function getRelatedSwarmTypes(
  meta: SwarmTypeMetadata,
  limit = 4
): Promise<SwarmTypeMetadata[]> {
  const entries = await getSwarmTypes();
  return entries
    .filter(
      (entry) =>
        entry.category === meta.category &&
        entry.swarm_type !== meta.swarm_type
    )
    .slice(0, limit);
}
