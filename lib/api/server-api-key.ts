import crypto from 'crypto';
import { type SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { AUTO_CREATED_KEY_NAME } from '@/lib/api/api-key-constants';

export function generateApiKey(): string {
  // Matches the swarms.world key format: "sk-" + 64 hex chars.
  return `sk-${crypto.randomBytes(32).toString('hex')}`;
}

// One auto-creation per user at a time: the first dashboard load fires several
// API routes in parallel, and each would otherwise race to insert a key.
const inFlightCreates = new Map<string, Promise<string | null>>();

// The dashboard alone fires half a dozen API routes per load, and several
// hooks poll. Without caching, every one of those requests re-ran two
// Supabase round trips (auth.getUser + the key SELECT) even when the route's
// own response cache was warm. Both lookups are cached in-memory here.
//
// authCache maps a raw access token -> userId. Entries are only written
// after supabase.auth.getUser() has validated that exact token, so a forged
// token can never enter the cache — it just falls through to getUser and
// gets rejected. The trade-off: a revoked session keeps resolving for up to
// AUTH_CACHE_TTL_MS after revocation.
const AUTH_CACHE_TTL_MS = 60_000;
const authCache = new Map<string, { userId: string; expiresAt: number }>();

// keyCache maps userId -> API key. Invalidated when the user creates or
// deletes a key (see invalidateApiKeyCache callers in the api-keys routes).
const KEY_CACHE_TTL_MS = 5 * 60_000;
const keyCache = new Map<string, { key: string; expiresAt: number }>();

function pruneExpired(map: Map<string, { expiresAt: number }>): void {
  if (map.size < 500) return;
  const now = Date.now();
  for (const [k, v] of map) {
    if (v.expiresAt <= now) map.delete(k);
  }
}

/** Drop the cached key for a user after their key set changes. */
export function invalidateApiKeyCache(userId: string): void {
  keyCache.delete(userId);
}

/**
 * Return the user's newest active API key, creating one (named
 * `AUTO_CREATED_KEY_NAME`) if the user has none. Every signed-in user is
 * guaranteed a key of their own — there is deliberately no shared fallback.
 */
export async function ensureApiKeyForUser(
  admin: SupabaseClient,
  userId: string,
): Promise<string | null> {
  const cachedKey = keyCache.get(userId);
  if (cachedKey && cachedKey.expiresAt > Date.now()) return cachedKey.key;

  // `is_deleted` is nullable with default false. Legacy rows can be NULL, and
  // `eq(is_deleted, false)` excludes NULL because in SQL `NULL = false` is
  // NULL, not true. Filter for "not true" instead so both false and null rows
  // are kept.
  const { data, error } = await admin
    .from('swarms_cloud_api_keys')
    .select('key')
    .eq('user_id', userId)
    .not('is_deleted', 'is', true)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('[ensureApiKeyForUser] keys query error', {
      userId,
      code: error.code,
      message: error.message,
      details: error.details,
    });
    return null;
  }

  if (data?.key) {
    pruneExpired(keyCache);
    keyCache.set(userId, { key: data.key, expiresAt: Date.now() + KEY_CACHE_TTL_MS });
    return data.key;
  }

  const pending = inFlightCreates.get(userId);
  if (pending) return pending;

  const create = (async (): Promise<string | null> => {
    try {
      const key = generateApiKey();
      const { error: insertError } = await admin
        .from('swarms_cloud_api_keys')
        .insert({ name: AUTO_CREATED_KEY_NAME, key, user_id: userId });

      if (insertError) {
        console.error('[ensureApiKeyForUser] auto-create insert error', {
          userId,
          code: insertError.code,
          message: insertError.message,
        });
        return null;
      }

      console.info('[ensureApiKeyForUser] auto-created key for user', {
        userId,
      });
      keyCache.set(userId, { key, expiresAt: Date.now() + KEY_CACHE_TTL_MS });
      return key;
    } finally {
      inFlightCreates.delete(userId);
    }
  })();

  inFlightCreates.set(userId, create);
  return create;
}

export interface ApiKeyContext {
  apiKey: string | null;
  /** The authenticated user's id, when one was resolved. */
  userId: string | null;
}

/**
 * Resolve the Swarms API key for the current request: the signed-in user's
 * own key from `swarms_cloud_api_keys`, auto-created on first use if missing.
 *
 * Returns a null apiKey when there is no authenticated user — there is no
 * environment fallback, because a shared key would let one account see
 * another account's upstream data. The key is also never sourced from a
 * request header — that would let a signed-in user impersonate another
 * user's key by spoofing `x-api-key`.
 *
 * The userId comes back too so routes that cache per user don't have to run
 * their own `auth.getUser()` round trip on every request.
 */
export async function resolveApiKeyContext(): Promise<ApiKeyContext> {
  const hasSupabaseEnv = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );

  if (!hasSupabaseEnv) {
    console.warn('[resolveApiKey] supabase env vars missing', {
      hasUrl: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
      hasAnonKey: Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    });
    return { apiKey: null, userId: null };
  }

  try {
    const supabase = await createClient();

    // getSession only parses the auth cookie — no network. The unverified
    // token is used purely as a cache key; a userId is only ever cached after
    // getUser() has validated that exact token below.
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const token = session?.access_token ?? null;

    let userId: string | null = null;
    if (token) {
      const hit = authCache.get(token);
      if (hit && hit.expiresAt > Date.now()) userId = hit.userId;
    }

    if (!userId) {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) {
        console.error('[resolveApiKey] auth.getUser error', {
          message: userError.message,
        });
      }

      if (!user) {
        console.warn('[resolveApiKey] no authenticated user on request');
        return { apiKey: null, userId: null };
      }

      userId = user.id;
      if (token) {
        // Never cache past the token's own expiry.
        const tokenExpMs = session?.expires_at ? session.expires_at * 1000 : 0;
        const ttl = tokenExpMs
          ? Math.min(AUTH_CACHE_TTL_MS, tokenExpMs - Date.now())
          : AUTH_CACHE_TTL_MS;
        if (ttl > 0) {
          pruneExpired(authCache);
          authCache.set(token, { userId, expiresAt: Date.now() + ttl });
        }
      }
    }

    const admin = createAdminClient();
    if (!admin) {
      console.warn('[resolveApiKey] service role client unavailable', {
        hasServiceRoleKey: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
      });
      return { apiKey: null, userId };
    }

    return { apiKey: await ensureApiKeyForUser(admin, userId), userId };
  } catch (err) {
    console.error('[resolveApiKey] unexpected error', {
      message: err instanceof Error ? err.message : String(err),
    });
    return { apiKey: null, userId: null };
  }
}

/** Convenience wrapper for routes that only need the key. */
export async function resolveApiKey(): Promise<string | null> {
  return (await resolveApiKeyContext()).apiKey;
}
