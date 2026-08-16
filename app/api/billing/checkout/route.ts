import { NextRequest, NextResponse } from 'next/server';
import { getStripe } from '@/lib/billing/stripe';
import { getAuthedUser } from '@/lib/billing/auth';
import { isPlanId, priceIdForPlan, getPlan } from '@/lib/billing/plans';
import { switchPlan } from '@/lib/billing/switch';
import { createAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const user = await getAuthedUser();
  if (!user) {
    return NextResponse.json(
      { error: 'You must be signed in to upgrade.' },
      { status: 401 }
    );
  }

  const stripe = getStripe();
  if (!stripe) {
    return NextResponse.json(
      { error: 'Billing is not configured on this deployment.' },
      { status: 503 }
    );
  }

  let body: { plan?: string };
  try {
    body = (await request.json()) as { plan?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON in request body' }, { status: 400 });
  }

  if (!isPlanId(body.plan)) {
    return NextResponse.json({ error: 'Unknown plan.' }, { status: 400 });
  }

  const priceId = priceIdForPlan(body.plan);
  if (!priceId) {
    return NextResponse.json(
      { error: `No Stripe price is configured for the ${body.plan} plan.` },
      { status: 503 }
    );
  }

  // Checkout always opens a *new* subscription, and passes customer_email
  // rather than customer, so Stripe also mints a new Customer. Running it for
  // someone who already subscribes leaves two subscriptions billing at once
  // (see #141). So when a subscription exists, switch it in place instead of
  // opening Checkout: upgrades apply immediately with proration, downgrades at
  // period end. Only a stale local row (subscription actually ended in Stripe)
  // falls through to a fresh Checkout.
  const admin = createAdminClient();
  if (admin) {
    const { data: existing } = await admin
      .from('subscriptions')
      .select('id')
      .eq('user_id', user.id)
      .in('status', ['active', 'trialing'])
      .order('created', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existing?.id) {
      try {
        const outcome = await switchPlan({
          stripe,
          admin,
          userId: user.id,
          subscriptionId: existing.id as string,
          targetPlan: body.plan,
          targetPriceId: priceId,
        });

        if (outcome.kind === 'already_on_plan') {
          return NextResponse.json(
            {
              error: `You're already on the ${
                getPlan(outcome.plan)?.label ?? outcome.plan
              } plan.`,
            },
            { status: 409 }
          );
        }
        if (outcome.kind === 'blocked') {
          return NextResponse.json({ error: outcome.error }, { status: 409 });
        }
        if (outcome.kind !== 'no_subscription') {
          return NextResponse.json({
            switched: true,
            plan: outcome.plan,
            effective: outcome.kind === 'switched_now' ? 'now' : 'period_end',
            message: outcome.message,
          });
        }
        // no_subscription: the row was stale and has been re-synced — fall
        // through and open a normal Checkout session.
      } catch (error) {
        console.error('[api/billing/checkout] switch', error);

        const type = (error as { type?: string })?.type;
        const code = (error as { code?: string })?.code;
        // `error_if_incomplete` aborts the upgrade atomically when the
        // proration charge fails, so the subscription is unchanged here.
        if (type === 'StripeCardError') {
          return NextResponse.json(
            {
              error:
                'Your card was declined when charging the plan difference, so your plan was not changed. Update your payment method and try again.',
            },
            { status: 402 }
          );
        }
        if (code === 'subscription_payment_intent_requires_action') {
          return NextResponse.json(
            {
              error:
                'Your bank requires extra confirmation to charge the plan difference, which cannot be completed from here. Your plan was not changed — cancel your membership and re-subscribe through checkout instead.',
            },
            { status: 402 }
          );
        }
        return NextResponse.json(
          {
            error: 'Could not switch your plan. Please try again.',
            ...(type ? { stripe_error_type: type } : {}),
            ...(code ? { stripe_error_code: code } : {}),
          },
          { status: 500 }
        );
      }
    }
  }

  try {
    const origin = request.nextUrl.origin;

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      // Wallet sign-ins (Phantom) have an EMPTY-STRING email, and `'' ?? x`
      // keeps the empty string — Stripe rejects customer_email: "". Omit the
      // field entirely so Checkout collects an email on the payment page.
      customer_email: user.email?.trim() || undefined,
      line_items: [{ price: priceId, quantity: 1 }],
      client_reference_id: user.id,
      // Persisted on the subscription so the webhook can map it back to the user.
      subscription_data: {
        metadata: { supabase_user_id: user.id, plan: body.plan },
      },
      allow_promotion_codes: true,
      billing_address_collection: 'auto',
      success_url: `${origin}/settings?checkout=success`,
      cancel_url: `${origin}/settings?checkout=cancel`,
    });

    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error('[api/billing/checkout]', error);

    // Configuration problems (expired/rolled API key, price id missing from
    // the Stripe account) are not transient — surface them as such instead of
    // a generic "try again" 500.
    const type = (error as { type?: string })?.type;
    if (type === 'StripeAuthenticationError') {
      return NextResponse.json(
        {
          error:
            'Billing is misconfigured on this deployment: Stripe rejected the API key (expired or revoked). Site admins: roll the key in the Stripe dashboard and update STRIPE_SECRET_KEY.',
        },
        { status: 503 }
      );
    }
    const code = (error as { code?: string })?.code;
    if (type === 'StripeInvalidRequestError' && code === 'resource_missing') {
      return NextResponse.json(
        {
          error: `Billing is misconfigured on this deployment: the Stripe price for the ${body.plan} plan does not exist in this Stripe account/mode.`,
        },
        { status: 503 }
      );
    }
    if (type === 'StripePermissionError') {
      return NextResponse.json(
        {
          error:
            'Billing is misconfigured on this deployment: the Stripe key does not have permission to create Checkout Sessions. Site admins: use the full secret key (sk_live_…), not a restricted key, or grant the restricted key Checkout Sessions write access.',
        },
        { status: 503 }
      );
    }

    // Unrecognized failure: keep the copy generic for users, but attach
    // Stripe's error type/code (safe metadata, never secrets) so admins can
    // diagnose from the browser's network tab without server log access.
    return NextResponse.json(
      {
        error: 'Could not start checkout. Please try again.',
        ...(type ? { stripe_error_type: type } : {}),
        ...(code ? { stripe_error_code: code } : {}),
      },
      { status: 500 }
    );
  }
}
