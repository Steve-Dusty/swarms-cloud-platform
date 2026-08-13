import { NextRequest, NextResponse } from 'next/server';
import { getStripe } from '@/lib/billing/stripe';
import { getAuthedUser } from '@/lib/billing/auth';
import { isPlanId, priceIdForPlan } from '@/lib/billing/plans';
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
  // someone who already subscribes leaves two subscriptions billing at once.
  // Both persist as active (applySubscription upserts by Stripe id), while the
  // cancel and subscription routes both read
  // .order('created', desc).limit(1) — so only the newest is visible in
  // Settings and only the newest can be cancelled. The older one keeps
  // charging with no way to stop it from inside the app.
  const admin = createAdminClient();
  if (admin) {
    const { data: existing } = await admin
      .from('subscriptions')
      .select('id')
      .eq('user_id', user.id)
      .in('status', ['active', 'trialing'])
      .limit(1)
      .maybeSingle();

    if (existing?.id) {
      return NextResponse.json(
        {
          error:
            'You already have an active membership. Cancel it before starting a new one, so you are not billed for both.',
        },
        { status: 409 }
      );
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
