import { test, expect } from '@playwright/test';

import {
  bestEntitledPlan,
  isEntitled,
  resolveTier,
  type SubscriptionRow,
} from '../../lib/billing/entitlement';

/**
 * #165: `users.tier` must reflect everything the user is paying for, not just
 * the subscription whose webhook happens to be in flight.
 *
 * A user accumulates subscription rows by cancelling and resubscribing — the
 * Checkout guard only looks for active/trialing, so the old `canceled` row
 * stays behind. Stripe redelivers events for up to 3 days and guarantees no
 * ordering, so a webhook for that dead subscription can arrive at any time.
 * Deciding the tier from it alone revokes access the live subscription pays for.
 *
 * Pure-function tests — no page, no network, no Stripe, no Supabase. Run
 * without booting the dev server: `pnpm test:unit`.
 */

// planForPriceId maps a Stripe price id back to a plan through these env vars,
// so the fixtures have to agree with whatever the environment declares.
const PRO_PRICE = process.env.STRIPE_PRICE_PRO ?? '';
const PREMIUM_PRICE = process.env.STRIPE_PRICE_PREMIUM ?? '';

const row = (
  id: string,
  status: string,
  price_id: string | null
): SubscriptionRow => ({ id, status, price_id });

test.describe('isEntitled', () => {
  for (const status of ['active', 'trialing']) {
    test(`${status} entitles`, () => {
      expect(isEntitled(status)).toBe(true);
    });
  }

  // past_due deliberately does not entitle: /api/billing/subscription surfaces
  // it so the user can fix payment, but it must not grant paid access.
  for (const status of [
    'canceled',
    'past_due',
    'incomplete',
    'incomplete_expired',
    'unpaid',
    'paused',
    null,
    undefined,
  ]) {
    test(`${String(status)} does not entitle`, () => {
      expect(isEntitled(status)).toBe(false);
    });
  }
});

test.describe('entitlement decision', () => {
  test.skip(
    !PRO_PRICE || !PREMIUM_PRICE,
    'STRIPE_PRICE_PRO and STRIPE_PRICE_PREMIUM must be set to map prices to plans'
  );

  test('an entitled subscription grants its own plan', () => {
    expect(
      resolveTier({ entitled: true, plan: 'premium', peers: [] })
    ).toBe('premium');
  });

  test('a non-entitled subscription downgrades when nothing else entitles', () => {
    expect(resolveTier({ entitled: false, plan: 'premium', peers: [] })).toBe(
      'free'
    );
  });

  test('a stale subscription does not downgrade a user with an active one', () => {
    // The regression. Before this change the caller wrote 'free' here, and the
    // account lost premium while still being billed for it.
    expect(
      resolveTier({
        entitled: false,
        plan: 'premium',
        peers: [row('sub_new', 'active', PREMIUM_PRICE)],
      })
    ).toBe('premium');
  });

  test('a trialing peer also preserves entitlement', () => {
    expect(
      resolveTier({
        entitled: false,
        plan: 'pro',
        peers: [row('sub_new', 'trialing', PRO_PRICE)],
      })
    ).toBe('pro');
  });

  test('a peer that does not itself entitle is ignored', () => {
    expect(
      resolveTier({
        entitled: false,
        plan: 'pro',
        peers: [row('sub_dead', 'canceled', PREMIUM_PRICE)],
      })
    ).toBe('free');
  });

  test('with two entitled peers the user keeps the higher-ranked plan', () => {
    // Order of the rows must not decide the outcome.
    const peers = [
      row('sub_pro', 'active', PRO_PRICE),
      row('sub_prem', 'active', PREMIUM_PRICE),
    ];
    expect(resolveTier({ entitled: false, plan: 'pro', peers })).toBe('premium');
    expect(
      resolveTier({ entitled: false, plan: 'pro', peers: [...peers].reverse() })
    ).toBe('premium');
  });

  test('a failed peer lookup fails closed', () => {
    // null means the query errored. Without the list we cannot prove the user
    // is still entitled, and leaving a cancelled account paid is the worse error.
    expect(
      resolveTier({ entitled: false, plan: 'premium', peers: null })
    ).toBe('free');
  });

  test('an entitled subscription on an unrecognized price leaves the tier alone', () => {
    // null is distinct from 'free': it means write nothing. Granting is
    // impossible (no plan) and revoking would be wrong.
    expect(resolveTier({ entitled: true, plan: null, peers: [] })).toBeNull();
  });

  test('an unrecognized price cannot downgrade an otherwise entitled user', () => {
    expect(
      resolveTier({
        entitled: false,
        plan: null,
        peers: [row('sub_new', 'active', PREMIUM_PRICE)],
      })
    ).toBe('premium');
  });
});

test.describe('bestEntitledPlan', () => {
  test.skip(
    !PRO_PRICE || !PREMIUM_PRICE,
    'STRIPE_PRICE_PRO and STRIPE_PRICE_PREMIUM must be set to map prices to plans'
  );

  test('no rows yields null', () => {
    expect(bestEntitledPlan([])).toBeNull();
  });

  test('rows on prices this deployment does not recognize are ignored', () => {
    expect(
      bestEntitledPlan([row('sub_legacy', 'active', 'price_not_configured')])
    ).toBeNull();
  });

  test('a null price id is ignored', () => {
    // service.ts persists price_id: null when the FK to `prices` fails.
    expect(bestEntitledPlan([row('sub_x', 'active', null)])).toBeNull();
  });
});
