import 'server-only';
import type Stripe from 'stripe';
import type { SupabaseClient } from '@supabase/supabase-js';
import { PLANS, getPlan, planForPriceId, type PlanId } from './plans';
import { applySubscription } from './service';

/**
 * Outcome of attempting an in-place plan switch on an existing subscription.
 *
 * - `no_subscription`: the local row was stale — the Stripe subscription is
 *   gone or ended. The row has been re-synced; the caller should proceed to a
 *   normal Checkout.
 * - `switched_now`: upgrade applied immediately with proration.
 * - `scheduled`: downgrade queued for the end of the paid period.
 * - `released_schedule`: the user re-picked their current plan while a
 *   downgrade was pending; the pending change was canceled.
 * - `already_on_plan` / `blocked`: nothing was changed.
 */
export type SwitchOutcome =
  | { kind: 'no_subscription' }
  | { kind: 'switched_now'; plan: PlanId; message: string }
  | { kind: 'scheduled'; plan: PlanId; message: string }
  | { kind: 'released_schedule'; plan: PlanId; message: string }
  | { kind: 'already_on_plan'; plan: PlanId }
  | { kind: 'blocked'; error: string };

/** Position in PLANS is the plan order: later = more expensive. */
function planRank(id: PlanId): number {
  return PLANS.findIndex((p) => p.id === id);
}

function formatUnixDate(unix: number | null | undefined): string | null {
  if (typeof unix !== 'number') return null;
  return new Date(unix * 1000).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Switch an existing subscription to another plan without opening a second
 * subscription (see #141 for the double-billing this replaces):
 *
 * - Upgrades apply immediately: the subscription item's price is swapped with
 *   `always_invoice` proration, so unused time on the old plan is credited and
 *   the difference is charged right away. `error_if_incomplete` makes the
 *   charge atomic — if the card fails, the subscription is left untouched and
 *   the Stripe error propagates to the caller to map to a response.
 * - Downgrades keep the plan the user already paid for until the period ends,
 *   via a subscription schedule: one phase pinning the current price to the
 *   current period, then one cycle of the new price, then `release` back to a
 *   plain subscription renewing on the new price.
 *
 * Any pending schedule is released before a new change is applied, and a
 * pending cancellation is cleared — choosing a plan means the user is staying.
 */
export async function switchPlan(opts: {
  stripe: Stripe;
  admin: SupabaseClient;
  userId: string;
  subscriptionId: string;
  targetPlan: PlanId;
  targetPriceId: string;
}): Promise<SwitchOutcome> {
  const { stripe, admin, userId, subscriptionId, targetPlan, targetPriceId } =
    opts;

  let sub: Stripe.Subscription;
  try {
    sub = await stripe.subscriptions.retrieve(subscriptionId);
  } catch (error) {
    // The row exists locally but the subscription is gone in Stripe (deleted
    // from the dashboard, or test data wiped). Not a switch — subscribe fresh.
    if ((error as { code?: string })?.code === 'resource_missing') {
      return { kind: 'no_subscription' };
    }
    throw error;
  }

  // The local row said active/trialing; Stripe disagrees. Heal the row so the
  // guard stops tripping, then let the caller run a normal Checkout.
  if (sub.status === 'canceled' || sub.status === 'incomplete_expired') {
    await applySubscription(admin, sub, userId);
    return { kind: 'no_subscription' };
  }

  if (sub.status !== 'active' && sub.status !== 'trialing') {
    return {
      kind: 'blocked',
      error: `Your current membership has a payment problem (status: ${sub.status}). Fix the payment or cancel it before switching plans.`,
    };
  }

  const item = sub.items.data[0];
  const currentPriceId = item?.price?.id ?? null;
  const currentPlan = planForPriceId(currentPriceId);
  const scheduleId =
    typeof sub.schedule === 'string' ? sub.schedule : (sub.schedule?.id ?? null);

  const targetLabel = getPlan(targetPlan)?.label ?? targetPlan;

  if (currentPlan === targetPlan) {
    if (scheduleId) {
      // They had a downgrade pending and re-picked their current plan: undo
      // the pending change rather than reporting a no-op.
      await stripe.subscriptionSchedules.release(scheduleId);
      const refreshed = await stripe.subscriptions.retrieve(sub.id);
      await applySubscription(admin, refreshed, userId);
      return {
        kind: 'released_schedule',
        plan: targetPlan,
        message: `Your scheduled plan change was canceled. You'll stay on ${targetLabel}.`,
      };
    }
    return { kind: 'already_on_plan', plan: targetPlan };
  }

  if (!currentPlan || !item || !currentPriceId) {
    // A price this deployment's env vars don't recognize (legacy price,
    // wrong Stripe mode). Upgrade vs downgrade can't be reasoned about.
    return {
      kind: 'blocked',
      error:
        'Your current subscription uses a price this deployment does not recognize, so it cannot be switched automatically. Cancel it before choosing a new plan.',
    };
  }

  // A pending downgrade is superseded by whatever the user picks now.
  if (scheduleId) {
    await stripe.subscriptionSchedules.release(scheduleId);
  }

  const currentLabel = getPlan(currentPlan)?.label ?? currentPlan;

  if (planRank(targetPlan) > planRank(currentPlan)) {
    const updated = await stripe.subscriptions.update(sub.id, {
      items: [{ id: item.id, price: targetPriceId }],
      proration_behavior: 'always_invoice',
      payment_behavior: 'error_if_incomplete',
      cancel_at_period_end: false,
      metadata: { ...sub.metadata, plan: targetPlan },
    });
    // Sync now rather than waiting on the webhook, so Settings reflects the
    // new plan on the next fetch.
    await applySubscription(admin, updated, userId);
    return {
      kind: 'switched_now',
      plan: targetPlan,
      message: `You're on ${targetLabel} now. Unused ${currentLabel} time was credited and the difference charged to your payment method.`,
    };
  }

  // Downgrade: the user paid for the current plan through the period end, so
  // keep it until then. Clearing a pending cancellation first — downgrading
  // means they intend to stay.
  if (sub.cancel_at_period_end) {
    await stripe.subscriptions.update(sub.id, { cancel_at_period_end: false });
  }

  // The second phase must state how long it runs before the schedule
  // releases; one billing interval of the target price.
  const targetPrice = await stripe.prices.retrieve(targetPriceId);
  const targetInterval = targetPrice.recurring?.interval ?? 'month';
  const targetIntervalCount = targetPrice.recurring?.interval_count ?? 1;

  const schedule = await stripe.subscriptionSchedules.create({
    from_subscription: sub.id,
  });
  const phase = schedule.phases[0];
  await stripe.subscriptionSchedules.update(schedule.id, {
    phases: [
      {
        items: [{ price: currentPriceId, quantity: item.quantity ?? 1 }],
        start_date: phase.start_date,
        end_date: phase.end_date,
        // Phase metadata overwrites subscription metadata on entry — carry it
        // so `supabase_user_id` survives and the webhook can map the user.
        metadata: { ...sub.metadata },
      },
      {
        items: [{ price: targetPriceId, quantity: item.quantity ?? 1 }],
        duration: {
          interval: targetInterval,
          interval_count: targetIntervalCount,
        },
        proration_behavior: 'none',
        metadata: { ...sub.metadata, plan: targetPlan },
      },
    ],
    // After one cycle on the new price, detach the schedule; the subscription
    // keeps renewing on the new price as a plain subscription.
    end_behavior: 'release',
  });

  const refreshed = await stripe.subscriptions.retrieve(sub.id);
  await applySubscription(admin, refreshed, userId);

  const switchDate = formatUnixDate(item.current_period_end);
  return {
    kind: 'scheduled',
    plan: targetPlan,
    message: switchDate
      ? `You'll switch to ${targetLabel} on ${switchDate}. ${currentLabel} stays active until then.`
      : `You'll switch to ${targetLabel} at the end of your current billing period. ${currentLabel} stays active until then.`,
  };
}
