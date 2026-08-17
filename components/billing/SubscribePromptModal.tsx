'use client';

import React, { useEffect, useState } from 'react';
import { PlanSelectModal } from '@/components/onboarding/PlanSelectModal';
import { useSubscription } from '@/lib/hooks/useSubscription';
import { useRateLimits } from '@/lib/hooks/useRateLimits';
import { useOnboardingStore } from '@/lib/store/onboarding-store';

/** Wiped on sign-out (see lib/auth/client-storage.ts). */
export const SUBSCRIBE_PROMPT_SNOOZE_KEY = 'subscribe-prompt-snooze';
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Pops the Free / Pro / Premium plan picker for users who have no plan
 * anywhere, encouraging them to subscribe (the paid buttons go through
 * `/api/billing/checkout` to Stripe).
 *
 * Deliberately conservative about when it appears:
 * - only once BOTH plan sources are loaded and agree the user is free — the
 *   upstream api.swarms.world tier and the platform Stripe subscription can
 *   disagree, and nagging a paying user is worse than not prompting;
 * - never while onboarding's own plan prompt hasn't run, so a brand-new user
 *   doesn't get two plan modals;
 * - dismissing it ("Decide later" or heading to checkout) snoozes it for 7
 *   days per browser.
 */
export function SubscribePromptModal() {
  const { data: subscription } = useSubscription();
  const { rateLimits } = useRateLimits();
  const planPrompt = useOnboardingStore((s) => s.planPrompt);
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const upstreamTier = rateLimits?.tier?.trim().toLowerCase() || null;
  const upstreamFree = Boolean(
    upstreamTier && !['pro', 'premium', 'enterprise'].includes(upstreamTier),
  );
  const platformFree = Boolean(
    subscription?.configured && subscription.tier && !subscription.plan,
  );
  const shouldPrompt =
    upstreamFree && platformFree && planPrompt === 'done' && !dismissed;

  useEffect(() => {
    if (!shouldPrompt) return;
    try {
      const snoozedAt = Number(
        window.localStorage.getItem(SUBSCRIBE_PROMPT_SNOOZE_KEY) || 0,
      );
      if (snoozedAt && Date.now() - snoozedAt < SNOOZE_MS) return;
    } catch {
      // Storage unavailable: fall through and show the prompt.
    }
    // Small delay so the modal doesn't flash over a page that is still
    // painting its first data.
    const timer = setTimeout(() => setOpen(true), 800);
    return () => clearTimeout(timer);
  }, [shouldPrompt]);

  const snooze = () => {
    try {
      window.localStorage.setItem(
        SUBSCRIBE_PROMPT_SNOOZE_KEY,
        String(Date.now()),
      );
    } catch {
      // not fatal
    }
    setOpen(false);
    setDismissed(true);
  };

  return (
    <PlanSelectModal
      isOpen={open}
      onContinueFree={snooze}
      onBeforeCheckoutRedirect={snooze}
    />
  );
}
