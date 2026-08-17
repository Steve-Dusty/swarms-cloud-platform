'use client';

import React from 'react';
import { useSubscription, isActiveStatus } from '@/lib/hooks/useSubscription';

function formatDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Compact status of the user's platform Stripe subscription, droppable next
 * to any tier display:
 *
 * - active/trialing, renewing      -> "Renews Sep 12" (success tone)
 * - active but set to cancel      -> "Ends Sep 12" (warning tone)
 * - past_due                       -> "Payment issue" (danger tone)
 * - no subscription / not configured -> renders nothing
 *
 * This describes the subscription bought through this platform's own billing.
 * The upstream api.swarms.world tier is a separate plan with no status API,
 * so a user who is premium upstream but has no platform subscription simply
 * shows no chip.
 */
export function SubscriptionStatusChip() {
  const { data } = useSubscription();

  if (!data?.configured || !data.status) return null;

  if (data.status === 'past_due') {
    return (
      <span
        className="inline-flex items-center px-1.5 h-5 rounded-sm border border-danger/40 bg-danger/10 text-[10px] font-medium uppercase tracking-wider text-danger"
        title="The last payment failed. Update your payment method in Settings to keep your plan."
      >
        Payment issue
      </span>
    );
  }

  if (!isActiveStatus(data.status)) return null;

  const date = formatDate(data.currentPeriodEnd);
  if (data.cancelAtPeriodEnd) {
    return (
      <span
        className="inline-flex items-center px-1.5 h-5 rounded-sm border border-warning/40 bg-warning/10 text-[10px] font-medium uppercase tracking-wider text-warning"
        title="Your subscription is set to cancel. Resume it in Settings to keep your plan."
      >
        {date ? `Ends ${date}` : 'Ending'}
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center px-1.5 h-5 rounded-sm border border-success/40 bg-success/10 text-[10px] font-medium uppercase tracking-wider text-success"
      title="Your subscription is active."
    >
      {date ? `Renews ${date}` : 'Active'}
    </span>
  );
}
