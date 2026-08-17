'use client';

import { clearDashboardCache } from '@/lib/cache/dashboard-cache';

/**
 * localStorage keys that hold per-user data and must be wiped on sign-out so
 * the next account that signs in on the same browser does not inherit them.
 *
 * Intentionally excludes `ui-store` (theme, viewMode, sidebarOpen), which is
 * UI preference, not user data.
 */
const USER_SCOPED_KEYS = [
  'agent-store', // zustand: created agents + execution history
  'workflow-store', // zustand: saved workflows, incl. prompts and run output
  'chat-conversation-v1', // /chat: agent configs + full message transcript
  'prompt-architect-history', // prompt generator history
  'recentApps', // recently visited apps
  'onboarding-store', // zustand: first-run wizard progress
  'subscribe-prompt-snooze', // dashboard plan-prompt snooze timestamp
];

export function clearUserScopedStorage() {
  if (typeof window === 'undefined') return;
  try {
    for (const key of USER_SCOPED_KEYS) {
      window.localStorage.removeItem(key);
    }
    // Persisted dashboard payloads (credits, rate limits, logs, ...) are
    // keyed by user id and cleared wholesale here as well.
    clearDashboardCache();
  } catch {
    // Storage may be unavailable (privacy mode, full disk); not fatal.
  }
}
