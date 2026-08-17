'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PlanSelectModal } from '@/components/onboarding/PlanSelectModal';
import { useRateLimits } from '@/lib/hooks/useRateLimits';

/**
 * Blocking upgrade gate for pages backed by premium-only API endpoints
 * (Workflow Builder, Auto Agent Builder, Batch runs, ...).
 *
 * When the session's tier is positively known not to be paid, the
 * Free/Pro/Premium picker opens (paid buttons go to Stripe Checkout). Closing
 * it without upgrading — the X, the backdrop, or "Back to dashboard" —
 * navigates to the dashboard: the endpoint would reject every run anyway, so
 * there is nothing useful to do on the page. Returning to the page re-opens
 * the gate.
 *
 * Gates on the UPSTREAM api.swarms.world tier — the one that actually
 * rejects these endpoints — not the platform's own Stripe plan, which can
 * disagree. Pro, Premium, and Enterprise all pass; while the tier is still
 * loading, nothing fires.
 */
export function PremiumEndpointGate({ feature }: { feature: string }) {
  const router = useRouter();
  const { rateLimits } = useRateLimits();
  const [open, setOpen] = useState(false);
  // Set once the user has picked an exit (dashboard or checkout) so the
  // effect doesn't re-open the modal while navigation is in flight.
  const [leaving, setLeaving] = useState(false);

  const tier = rateLimits?.tier?.trim().toLowerCase() || null;
  const isKnownFree = Boolean(
    tier && !['pro', 'premium', 'enterprise'].includes(tier),
  );

  useEffect(() => {
    if (!isKnownFree || leaving) return;
    // Small delay so the modal doesn't flash while the page is still painting.
    const timer = setTimeout(() => setOpen(true), 500);
    return () => clearTimeout(timer);
  }, [isKnownFree, leaving]);

  const backToDashboard = () => {
    setLeaving(true);
    setOpen(false);
    router.push('/');
  };

  const headingToCheckout = () => {
    setLeaving(true);
    setOpen(false);
  };

  return (
    <PlanSelectModal
      isOpen={open}
      onContinueFree={backToDashboard}
      onBeforeCheckoutRedirect={headingToCheckout}
      title={`${feature} is a premium feature`}
      intro={`${feature} runs on a premium-only API endpoint. Upgrade to Pro or Premium to use it, or head back to the dashboard.`}
      dismissLabel="Back to dashboard"
    />
  );
}
