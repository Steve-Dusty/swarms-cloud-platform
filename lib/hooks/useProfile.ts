'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { apiFetch } from '@/lib/api/client-fetch';

/** First non-empty string among the candidates, or null. */
function firstString(...values: unknown[]): string | null {
  for (const v of values) {
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return null;
}

export interface UserProfile {
  id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  username: string | null;
  tier: string | null;
}

interface UseProfileResult {
  profile: UserProfile | null;
  isLoading: boolean;
  error: string | null;
  refetch: () => void;
}

export function useProfile(): UseProfileResult {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchProfile = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const supabase = createClient();
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw userError;
      if (!user) {
        setProfile(null);
        return;
      }

      const { data: row, error: rowError } = await supabase
        .from('users')
        .select('id, email, full_name, avatar_url, username, tier')
        .eq('id', user.id)
        .maybeSingle();

      if (rowError && rowError.code !== 'PGRST116') throw rowError;

      // OAuth providers put the user's identity in auth metadata (Google:
      // full_name/picture, GitHub: name/avatar_url), but nothing writes it to
      // public.users — so rows sit with NULLs and the UI shows initials
      // instead of the real name and photo. Fall back to the metadata here.
      const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
      const metaName = firstString(meta.full_name, meta.name);
      const metaAvatar = firstString(meta.avatar_url, meta.picture);

      setProfile({
        id: user.id,
        email: row?.email ?? user.email ?? null,
        full_name: row?.full_name ?? metaName,
        avatar_url: row?.avatar_url ?? metaAvatar,
        username: row?.username ?? null,
        tier: row?.tier ?? null,
      });

      // Persist the provider identity into public.users once, so the rest of
      // the platform (and the next load) doesn't depend on auth metadata.
      // Fire-and-forget: the UI above already shows the merged values.
      const sync: { full_name?: string; avatar_url?: string } = {};
      if (!row?.full_name && metaName) sync.full_name = metaName;
      if (!row?.avatar_url && metaAvatar) sync.avatar_url = metaAvatar;
      if (Object.keys(sync).length > 0) {
        void apiFetch('/api/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sync),
        }).catch(() => {
          // Non-fatal: display already works from the metadata fallback.
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load profile.');
      setProfile(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  return { profile, isLoading, error, refetch: fetchProfile };
}

export function getInitials(profile: Pick<UserProfile, 'full_name' | 'username' | 'email'> | null): string {
  if (!profile) return '?';
  const source =
    profile.full_name?.trim() ||
    profile.username?.trim() ||
    profile.email?.trim() ||
    '';
  if (!source) return '?';
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  if (parts.length === 0) return source.slice(0, 1).toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}
