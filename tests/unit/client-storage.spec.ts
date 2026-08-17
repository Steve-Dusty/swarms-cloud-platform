import { test, expect } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { USER_SCOPED_KEYS } from '../../lib/auth/client-storage';

/**
 * Sign-out must not leave one account's data on the browser for the next one.
 *
 * `clearUserScopedStorage` wipes a hand-written list of keys, and that list
 * drifts: `/chat` persists its agent configs and full message transcript
 * under `chat-conversation-v1` and was never added, so signing out and
 * signing in as someone else on the same browser restored the previous
 * account's conversation.
 *
 * So rather than assert the list contains today's keys, this discovers every
 * localStorage key the app actually writes and fails on any that is neither
 * cleared nor explicitly declared UI-only. A new persisted store fails here
 * until someone decides which bucket it belongs in.
 *
 * Pure-function test — no page, no network: `pnpm test:unit`.
 */

// Keys that are deliberately kept across sign-out because they hold no user
// data. Adding to this list is a decision, not a default.
const UI_ONLY_KEYS = ['ui-store'];

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === '.next') continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.tsx?$/.test(entry)) out.push(full);
  }
  return out;
}

function discoveredKeys(): Map<string, string> {
  const found = new Map<string, string>();
  for (const file of ['app', 'components', 'lib'].flatMap((d) => sourceFiles(d))) {
    if (file.endsWith('lib/auth/client-storage.ts')) continue;
    const src = readFileSync(file, 'utf8');

    // `const STORAGE_KEY = 'chat-conversation-v1'` — page-level persistence.
    for (const m of src.matchAll(/STORAGE_KEY\s*=\s*'([^']+)'/g)) found.set(m[1], file);

    // zustand `persist(..., { name: 'agent-store' })` — store persistence.
    if (src.includes('persist(')) {
      for (const m of src.matchAll(/^\s{6}name:\s*'([^']+)',/gm)) found.set(m[1], file);
    }
  }
  return found;
}

test('every persisted localStorage key is either cleared on sign-out or declared UI-only', () => {
  const found = discoveredKeys();
  expect(found.size, 'key discovery found nothing — the patterns went stale').toBeGreaterThan(3);

  const unaccounted = [...found]
    .filter(([key]) => !USER_SCOPED_KEYS.includes(key) && !UI_ONLY_KEYS.includes(key))
    .map(([key, file]) => `${key} (${file})`);

  expect(unaccounted, 'persisted keys that survive sign-out').toEqual([]);
});

test('no key is cleared that nothing writes', () => {
  const found = discoveredKeys();
  const stale = USER_SCOPED_KEYS.filter((key) => !found.has(key));
  expect(stale, 'keys removed on sign-out that no code writes any more').toEqual([]);
});
