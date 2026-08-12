import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * Fired by the API keys page after a key is successfully created so the
 * onboarding wizard can advance without polling.
 */
export const API_KEY_CREATED_EVENT = 'swarms:api-key-created';

/**
 * - 'unseen'    → eligibility not yet decided; the wizard checks whether the
 *                 account has zero API keys and zero agents before starting.
 * - 'active'    → the guided flow is running (`step` tracks progress).
 * - 'completed' → finished the tour, or was never eligible (existing user).
 * - 'dismissed' → explicitly skipped; never shown again.
 */
export type OnboardingStatus = 'unseen' | 'active' | 'completed' | 'dismissed';

/**
 * 1 = create an API key, 2 = find your models, 3 = try the playground,
 * 4 = final "keep exploring" modal.
 */
export type OnboardingStep = 1 | 2 | 3 | 4;

/**
 * Post-tour plan upsell:
 * - 'unseen'  → never requested; existing accounts that skip the tour via the
 *               eligibility check stay here forever.
 * - 'pending' → the tour just finished (or was clicked away); show the plan
 *               modal once.
 * - 'done'    → shown and answered (or the user is already on a paid plan).
 */
export type PlanPromptState = 'unseen' | 'pending' | 'done';

interface OnboardingStore {
  status: OnboardingStatus;
  step: OnboardingStep;
  /** The intro modal has been acknowledged; show the compact step card instead. */
  welcomeSeen: boolean;
  /** Supabase user id the persisted state belongs to. */
  userId: string | null;
  planPrompt: PlanPromptState;

  /**
   * Bind the store to the signed-in user. Switching accounts (even without a
   * clean sign-out that wipes localStorage) resets the wizard so one user's
   * progress never applies to another.
   */
  syncUser: (userId: string) => void;
  start: () => void;
  /** Re-run the tour from the beginning (settings → "Restart tour"). */
  restart: () => void;
  /** Advance forward only — late signals can never move the flow backwards. */
  advance: (step: OnboardingStep) => void;
  markWelcomeSeen: () => void;
  dismiss: () => void;
  complete: () => void;
  /** Queue the one-time plan upsell; no-op once it has already been shown. */
  requestPlanPrompt: () => void;
  /** The upsell was answered (or suppressed); never show it again. */
  resolvePlanPrompt: () => void;
}

export const useOnboardingStore = create<OnboardingStore>()(
  persist(
    (set) => ({
      status: 'unseen',
      step: 1,
      welcomeSeen: false,
      userId: null,
      planPrompt: 'unseen',

      syncUser: (userId) =>
        set((state) =>
          state.userId === userId
            ? state
            : {
                userId,
                status: 'unseen',
                step: 1,
                welcomeSeen: false,
                planPrompt: 'unseen',
              },
        ),

      start: () => set({ status: 'active', step: 1, welcomeSeen: false }),

      restart: () => set({ status: 'active', step: 1, welcomeSeen: false }),

      advance: (step) =>
        set((state) => (step > state.step ? { step } : state)),

      markWelcomeSeen: () => set({ welcomeSeen: true }),

      dismiss: () => set({ status: 'dismissed' }),

      complete: () => set({ status: 'completed' }),

      requestPlanPrompt: () =>
        set((state) =>
          state.planPrompt === 'unseen' ? { planPrompt: 'pending' } : state,
        ),

      resolvePlanPrompt: () => set({ planPrompt: 'done' }),
    }),
    {
      name: 'onboarding-store',
      version: 3,
      // v2 briefly shipped a five-step tour with an in-tour plan step; the
      // plan prompt now lives after the tour, so clamp any persisted step
      // back into the four-step range. v1 states pass through unchanged.
      migrate: (persisted) => {
        const state = persisted as { step?: number } & Record<string, unknown>;
        if (typeof state.step === 'number' && state.step > 4) {
          return { ...state, step: 4 };
        }
        return state;
      },
    }
  )
);
