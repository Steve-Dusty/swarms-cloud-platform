// Entitlement decision for a Stripe subscription sync. Kept free of
// `server-only` and of any Supabase call so it can be unit-tested directly —
// `service.ts` owns the queries and delegates the decision here.

import { planForPriceId, planRank, type PlanId } from './plans';

/** Statuses that grant access to paid features. */
export function isEntitled(status: string | null | undefined): boolean {
  return status === 'active' || status === 'trialing';
}

/** The subset of a `public.subscriptions` row the decision needs. */
export interface SubscriptionRow {
  id: string;
  status: string;
  price_id: string | null;
}

/**
 * The best plan among subscriptions that still entitle the user, or null when
 * none does.
 *
 * Ranked because two paid subscriptions can overlap briefly during a switch —
 * the user should keep the better plan, not whichever row the database returns
 * first. Rows on a price this deployment does not recognize are ignored: they
 * cannot be mapped to an entitlement.
 */
export function bestEntitledPlan(rows: SubscriptionRow[]): PlanId | null {
  const plans = rows
    .filter((row) => isEntitled(row.status))
    .map((row) => planForPriceId(row.price_id))
    .filter((plan): plan is PlanId => plan !== null);

  if (plans.length === 0) return null;
  return plans.sort((a, b) => planRank(b) - planRank(a))[0];
}

/**
 * Decide what to write to `users.tier` for a subscription that just changed.
 *
 * Returns `null` to mean "leave the tier alone" — distinct from `'free'`,
 * which is an explicit downgrade.
 *
 * @param entitled Whether the changed subscription's own status entitles.
 * @param plan     The changed subscription's plan, or null if its price is
 *                 not one this deployment recognizes.
 * @param peers    The user's *other* subscription rows, or null when that
 *                 lookup failed.
 */
export function resolveTier(args: {
  entitled: boolean;
  plan: PlanId | null;
  peers: SubscriptionRow[] | null;
}): PlanId | 'free' | null {
  const { entitled, plan, peers } = args;

  if (entitled) {
    // Entitled on a recognized price: grant it. Entitled on an unrecognized
    // price: there is no plan to grant and revoking would be wrong, so leave
    // the tier as it was — the same refusal `switchPlan` makes rather than
    // guessing at a legacy or wrong-mode price.
    return plan ?? null;
  }

  // Not entitled on this subscription. A user can hold several subscription
  // rows — cancelling and resubscribing leaves the old one behind, since the
  // Checkout guard only looks for active/trialing — and Stripe redelivers
  // events for up to 3 days with no ordering guarantee. Downgrading on this
  // subscription alone would revoke access a different, still-paying
  // subscription grants.
  //
  // A failed peer lookup (null) fails closed: without the list we cannot prove
  // the user is still entitled, and leaving a cancelled account on a paid tier
  // is the worse error.
  if (peers === null) return 'free';

  return bestEntitledPlan(peers) ?? 'free';
}
