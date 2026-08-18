import 'server-only';
import type Stripe from 'stripe';
import type { SupabaseClient } from '@supabase/supabase-js';
import { planForPriceId, type PlanId } from './plans';
import {
  isEntitled,
  resolveTier,
  type SubscriptionRow,
} from './entitlement';

export { isEntitled };

function toIso(unix: number | null | undefined): string | null {
  return typeof unix === 'number' ? new Date(unix * 1000).toISOString() : null;
}

/**
 * Sync a Stripe subscription into the app's data model:
 *   1. Upsert the row in `public.subscriptions` (matching the platform schema).
 *   2. Set the entitlement `users.tier` to the plan ('pro' | 'premium') while
 *      active/trialing. When this subscription is not entitled, the tier drops
 *      to 'free' only if no *other* subscription still entitles the user (#165).
 *
 * The user is resolved from `subscription_data.metadata.supabase_user_id`, which
 * we set at Checkout, so this does not depend on a customers table.
 */
export async function applySubscription(
  admin: SupabaseClient,
  sub: Stripe.Subscription,
  userIdOverride?: string
): Promise<void> {
  const userId = userIdOverride ?? sub.metadata?.supabase_user_id;
  if (!userId) {
    console.warn(
      `[billing] subscription ${sub.id} has no supabase_user_id metadata; skipping`
    );
    return;
  }

  const item = sub.items.data[0];
  const priceId = item?.price?.id ?? null;
  const plan: PlanId | null = planForPriceId(priceId);
  const entitled = isEntitled(sub.status);

  const row = {
    id: sub.id,
    user_id: userId,
    status: sub.status,
    metadata: sub.metadata ?? {},
    price_id: priceId,
    quantity: item?.quantity ?? null,
    cancel_at_period_end: sub.cancel_at_period_end ?? false,
    created: toIso(sub.created),
    current_period_start: toIso(item?.current_period_start),
    current_period_end: toIso(item?.current_period_end),
    ended_at: toIso(sub.ended_at),
    cancel_at: toIso(sub.cancel_at),
    canceled_at: toIso(sub.canceled_at),
    trial_start: toIso(sub.trial_start),
    trial_end: toIso(sub.trial_end),
    interval: item?.price?.recurring?.interval ?? null,
  };

  // The row is written before the entitlement decision so that the downgrade
  // branch below sees this subscription's *new* status when it looks for other
  // entitled rows. With the tier written first, a subscription could still be
  // 'active' in the table while being processed as canceled, and count itself
  // as its own reason to stay entitled. Upsert failures are handled rather
  // than thrown, so the tier is still written either way.
  const { error } = await admin.from('subscriptions').upsert(row);
  // If the price isn't present in `prices` yet, the FK fails — persist the row
  // without the price reference so status/entitlement still sync.
  if (error && /foreign key|price_id|violates/i.test(error.message)) {
    await admin.from('subscriptions').upsert({ ...row, price_id: null });
  } else if (error) {
    console.error('[billing] failed to upsert subscription', error);
  }

  // Peers are only needed to decide whether a non-entitling subscription
  // should actually downgrade the account, so the query is skipped entirely on
  // the common path where this subscription still entitles the user.
  const peers = entitled
    ? []
    : await otherSubscriptions(admin, userId, sub.id);

  const tier = resolveTier({ entitled, plan, peers });
  if (tier !== null) {
    await admin.from('users').update({ tier }).eq('id', userId);
  }
}

/**
 * The user's subscription rows other than `excludeId`, or null when the lookup
 * fails — `resolveTier` treats null as "cannot prove entitlement" and downgrades.
 *
 * Selects on active/trialing the same way the rest of the app identifies a live
 * subscription (`/api/billing/subscription`, `/api/billing/checkout`,
 * `/api/billing/sync`).
 */
async function otherSubscriptions(
  admin: SupabaseClient,
  userId: string,
  excludeId: string
): Promise<SubscriptionRow[] | null> {
  const { data, error } = await admin
    .from('subscriptions')
    .select('id, status, price_id')
    .eq('user_id', userId)
    .in('status', ['active', 'trialing'])
    .neq('id', excludeId);

  if (error) {
    console.error('[billing] could not check other subscriptions', error);
    return null;
  }

  return (data ?? []) as SubscriptionRow[];
}
