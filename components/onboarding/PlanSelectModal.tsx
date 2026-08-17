'use client';

import React, { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { apiFetch } from '@/lib/api/client-fetch';
import { useUIStore } from '@/lib/store/ui-store';
import { PLANS, SIGNUP_FREE_CREDIT, type PlanId } from '@/lib/billing/plans';
import { ArrowRight, Check, Loader2 } from 'lucide-react';

const FREE_FEATURES = [
  `$${SIGNUP_FREE_CREDIT} free credit on signup`,
  'Core agent and swarm endpoints',
  'Standard rate limits',
];

interface PlanSelectModalProps {
  isOpen: boolean;
  /** Free chosen (or the modal skipped): continue the tour, nothing to bill. */
  onContinueFree: () => void;
  /**
   * A paid plan's Stripe Checkout is about to open: advance the persisted
   * tour state now so the wizard doesn't re-show this step after the
   * redirect brings the user back.
   */
  onBeforeCheckoutRedirect: () => void;
  /** Override the modal title (defaults to the onboarding copy). */
  title?: string;
  /** Override the intro paragraph (defaults to the onboarding copy). */
  intro?: string;
  /** Override the footer dismiss button's label. */
  dismissLabel?: string;
}

/**
 * Onboarding plan picker: Free continues the tour as-is; Pro/Premium go
 * through the normal Stripe Checkout, whose webhook/sync path upserts
 * `public.subscriptions` and sets `users.tier` on success.
 */
export function PlanSelectModal({
  isOpen,
  onContinueFree,
  onBeforeCheckoutRedirect,
  title = 'Choose your plan',
  intro = 'Pick how you want to run on Swarms Cloud. Paid plans unlock premium endpoints like the Workflow Builder and Auto Agent Builder, higher rate limits, and the priority compute lane.',
  dismissLabel = 'Decide later — you can upgrade anytime in Settings',
}: PlanSelectModalProps) {
  const addToast = useUIStore((s) => s.addToast);
  const [busyPlan, setBusyPlan] = useState<PlanId | null>(null);

  const upgrade = async (plan: PlanId) => {
    setBusyPlan(plan);
    try {
      const res = await apiFetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Could not start checkout.');
      }
      if (json?.url) {
        onBeforeCheckoutRedirect();
        window.location.href = json.url as string;
        return;
      }
      // Already subscribed: the server switched the plan in place instead of
      // opening Checkout. Continue the tour — there is nothing to redirect to.
      if (json?.switched) {
        addToast({
          type: 'success',
          message: (json.message as string) || 'Your plan has been updated.',
          duration: 6000,
        });
        setBusyPlan(null);
        onContinueFree();
        return;
      }
      throw new Error('Could not start checkout.');
    } catch (e) {
      addToast({
        type: 'error',
        message: e instanceof Error ? e.message : 'Could not start checkout.',
        duration: 5000,
      });
      setBusyPlan(null);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onContinueFree}
      title={title}
      size="large"
      footer={
        <button
          type="button"
          onClick={onContinueFree}
          disabled={busyPlan !== null}
          className="text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
        >
          {dismissLabel}
        </button>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">{intro}</p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Free */}
          <PlanCard
            label="Free"
            priceLabel="$0"
            interval="/mo"
            blurb="Everything you need to start building."
            features={FREE_FEATURES}
            action={
              <button
                type="button"
                onClick={onContinueFree}
                disabled={busyPlan !== null}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-md border border-border bg-card text-foreground text-sm font-medium hover:bg-muted transition-colors disabled:opacity-50"
              >
                Continue with Free
              </button>
            }
          />

          {PLANS.map((plan) => (
            <PlanCard
              key={plan.id}
              label={plan.label}
              priceLabel={plan.priceLabel}
              interval={plan.interval}
              blurb={plan.blurb}
              features={plan.features}
              highlighted={plan.id === 'pro'}
              action={
                <button
                  type="button"
                  onClick={() => upgrade(plan.id)}
                  disabled={busyPlan !== null}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-md bg-foreground text-background text-sm font-medium hover:bg-foreground/90 transition-colors disabled:opacity-50"
                >
                  {busyPlan === plan.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <>
                      Upgrade to {plan.label}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              }
            />
          ))}
        </div>
      </div>
    </Modal>
  );
}

function PlanCard({
  label,
  priceLabel,
  interval,
  blurb,
  features,
  action,
  highlighted = false,
}: {
  label: string;
  priceLabel: string;
  interval: string;
  blurb: string;
  features: string[];
  action: React.ReactNode;
  highlighted?: boolean;
}) {
  return (
    <div
      className={`rounded-lg border p-4 flex flex-col gap-3 ${
        highlighted ? 'border-accent/50 bg-accent/5' : 'border-border bg-subtle/40'
      }`}
    >
      <div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-foreground">{label}</span>
          {highlighted && (
            <span className="inline-flex items-center px-1.5 h-4 rounded-sm bg-accent/10 border border-accent/30 text-[10px] font-medium uppercase tracking-wider text-accent">
              Popular
            </span>
          )}
        </div>
        <div className="flex items-baseline gap-1 mt-1">
          <span className="text-xl font-semibold tracking-tight text-foreground tabular-nums">
            {priceLabel}
          </span>
          <span className="text-xs text-muted-foreground">{interval}</span>
        </div>
        <p className="text-xs text-muted-foreground mt-1">{blurb}</p>
      </div>

      <ul className="space-y-1.5 flex-1">
        {features.map((f) => (
          <li key={f} className="flex items-start gap-2 text-xs text-foreground/90">
            <Check className="w-3.5 h-3.5 text-success flex-shrink-0 mt-0.5" />
            {f}
          </li>
        ))}
      </ul>

      {action}
    </div>
  );
}
