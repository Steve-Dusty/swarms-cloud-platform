'use client';

import React, { useEffect, useState } from 'react';
import { PlanSelectModal } from '@/components/onboarding/PlanSelectModal';
import { useRateLimits } from '@/lib/hooks/useRateLimits';

/**
 * Drop-in upgrade popup for pages backed by premium-only API endpoints
 * (Workflow Builder, Auto Agent Builder, Batch runs, ...).
 *
 * Shows the Free/Pro/Premium picker (paid buttons go to Stripe Checkout) when
 * the session's tier is positively known not to be paid. Gates on the
 * UPSTREAM api.swarms.world tier — the one that actually rejects these
 * endpoints — not the platform's own Stripe plan, which can disagree.
 *
 * Dismissal is remembered per feature for the browser tab's session, so the
 * user can still browse the page and gets re-prompted at most once per tab.
 */
export function PremiumEndpointGate({ feature }: { feature: string }) {
  const { rateLimits } = useRateLimits();
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const tier = rateLimits?.tier?.trim().toLowerCase() || null;
  const isKnownFree = Boolean(
    tier && !['pro', 'premium', 'enterprise'].includes(tier),
  );
  const sessionKey = `premium-gate-dismissed:${feature}`;

  useEffect(() => {
    if (!isKnownFree || dismissed) return;
    try {
      if (window.sessionStorage.getItem(sessionKey)) return;
    } catch {
      // Storage unavailable: fall through and show the prompt.
    }
    // Small delay so the modal doesn't flash while the page is still painting.
    const timer = setTimeout(() => setOpen(true), 500);
    return () => clearTimeout(timer);
  }, [isKnownFree, dismissed, sessionKey]);

  const close = () => {
    try {
      window.sessionStorage.setItem(sessionKey, '1');
    } catch {
      // not fatal
    }
    setOpen(false);
    setDismissed(true);
  };

  return (
    <PlanSelectModal
      isOpen={open}
      onContinueFree={close}
      onBeforeCheckoutRedirect={close}
      title={`${feature} is a premium feature`}
      intro={`${feature} runs on a premium-only API endpoint. Upgrade to Pro or Premium to use it — you can keep exploring the page either way, but runs need a paid plan.`}
    />
  );
}
