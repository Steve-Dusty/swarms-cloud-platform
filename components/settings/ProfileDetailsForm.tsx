'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { apiFetch } from '@/lib/api/client-fetch';
import { useUIStore } from '@/lib/store/ui-store';
import type { UserProfile } from '@/lib/hooks/useProfile';
import { Save } from 'lucide-react';

const fieldLabel =
  'text-[11px] font-medium text-muted-foreground uppercase tracking-wider';
const inputBase =
  'w-full h-9 rounded-md border border-border bg-input text-foreground text-sm px-3 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Fill in profile details that the sign-in method didn't provide. Wallet
 * sign-ins (Phantom) start with neither a name nor an email; email can only
 * be added while the account has none, so the field disappears once set.
 */
export function ProfileDetailsForm({
  profile,
  onSaved,
}: {
  profile: UserProfile;
  onSaved: () => void;
}) {
  const addToast = useUIStore((s) => s.addToast);
  const [fullName, setFullName] = useState(profile.full_name ?? '');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);

  const needsEmail = !profile.email;
  const nameChanged = fullName.trim() !== (profile.full_name ?? '').trim();
  const emailEntered = needsEmail && email.trim().length > 0;
  const emailValid = !emailEntered || EMAIL_RE.test(email.trim());

  const canSave =
    !saving &&
    emailValid &&
    ((nameChanged && fullName.trim().length > 0) || emailEntered);

  const save = async () => {
    const payload: { full_name?: string; email?: string } = {};
    if (nameChanged && fullName.trim()) payload.full_name = fullName.trim();
    if (emailEntered) payload.email = email.trim();

    setSaving(true);
    try {
      const res = await apiFetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not save your profile.');
      addToast({ type: 'success', message: 'Profile updated', duration: 2500 });
      onSaved();
    } catch (e) {
      addToast({
        type: 'error',
        message: e instanceof Error ? e.message : 'Could not save your profile.',
        duration: 5000,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-4 pt-4 border-t border-border space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <label className={fieldLabel} htmlFor="profile-full-name">
            Name
          </label>
          <input
            id="profile-full-name"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your display name"
            maxLength={120}
            className={inputBase}
          />
        </div>

        {needsEmail && (
          <div className="flex flex-col gap-1.5">
            <label className={fieldLabel} htmlFor="profile-email">
              Email
            </label>
            <input
              id="profile-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className={inputBase}
              aria-invalid={!emailValid}
            />
            <span
              className={`text-[11px] ${
                emailValid ? 'text-muted-foreground' : 'text-danger'
              }`}
            >
              {emailValid
                ? 'Your wallet sign-in has no email. Add one for receipts and billing.'
                : 'Enter a valid email address.'}
            </span>
          </div>
        )}
      </div>

      <Button variant="primary" size="sm" onClick={save} disabled={!canSave}>
        <Save className="w-3.5 h-3.5" />
        {saving ? 'Saving…' : 'Save profile'}
      </Button>
    </div>
  );
}
