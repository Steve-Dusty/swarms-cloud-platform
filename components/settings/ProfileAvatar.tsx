'use client';

import React, { useState } from 'react';
import { getInitials, type UserProfile } from '@/lib/hooks/useProfile';

/**
 * Round profile picture with an initials fallback.
 *
 * The img sends no referrer: Google's avatar host (lh3.googleusercontent.com)
 * intermittently 403s image requests that carry one, which made avatars
 * render as broken images even though the URL itself was valid. And if the
 * image still fails to load (content blockers, stale URL), onError swaps to
 * the initials instead of the browser's broken-image glyph.
 */
export function ProfileAvatar({
  profile,
}: {
  profile: Pick<UserProfile, 'full_name' | 'username' | 'email' | 'avatar_url'>;
}) {
  const [failed, setFailed] = useState(false);

  if (!profile.avatar_url || failed) {
    return (
      <div
        aria-hidden="true"
        className="w-14 h-14 rounded-full border border-border bg-subtle text-foreground flex items-center justify-center text-sm font-semibold tracking-tight flex-shrink-0"
      >
        {getInitials(profile)}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={profile.avatar_url}
      alt={profile.full_name || profile.username || 'Avatar'}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-14 h-14 rounded-full border border-border object-cover flex-shrink-0"
    />
  );
}
