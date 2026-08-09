import { test, expect } from '@playwright/test';
import { seedApiKey } from './_helpers';

const NAV_TARGETS = [
  { href: '/apps', heading: 'Apps' },
  { href: '/agents', heading: /agents/i },
  { href: '/history', heading: 'Execution history' },
  { href: '/models', heading: 'Models' },
  { href: '/swarms', heading: 'Swarm types' },
  { href: '/sdks', heading: 'SDKs' },
  { href: '/pricing', heading: 'Pricing calculator' },
  { href: '/prompts', heading: 'Prompt generator' },
  { href: '/settings', heading: 'Settings' },
];

test.describe('Navigation', () => {
  test.beforeEach(async ({ page }) => {
    await seedApiKey(page);
  });

  test('homepage renders brand and primary heading', async ({ page }) => {
    await page.goto('/');
    await expect(
      page.getByRole('link', { name: /swarms cloud/i }).first()
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 1, name: /dashboard/i })
    ).toBeVisible();
  });

  for (const { href, heading } of NAV_TARGETS) {
    test(`navbar link to ${href} loads its page`, async ({ page }) => {
      await page.goto('/');
      // Tab strip links live in the primary <nav>
      const nav = page.getByRole('navigation', { name: 'Primary' });
      await nav.getByRole('link', { name: new RegExp(`^${href.replace('/', '')}`, 'i') }).first().click();
      await page.waitForURL(`**${href}`);
      await expect(
        page.getByRole('heading', { level: 1, name: heading })
      ).toBeVisible();
    });
  }

  test('account icon in the navbar links to /settings', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('link', { name: /account settings/i })
      .click();
    await page.waitForURL('**/settings');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Settings' })
    ).toBeVisible();
  });
});

/**
 * Category filters on the swarm catalog (#115).
 *
 * Lives here rather than in its own spec to keep the suite from gaining a
 * file per fix; `/swarms` is already one of the NAV_TARGETS above.
 *
 * `/api/swarms` resolves the key server-side from the Supabase session, which
 * a Playwright run does not have, so the route is stubbed. That also pins the
 * category counts the chips are asserted against.
 */
const SWARM_METADATA = [
  { swarm_type: 'SequentialWorkflow', name: 'Sequential Workflow', description: 'One after another.', category: 'workflow' },
  { swarm_type: 'ConcurrentWorkflow', name: 'Concurrent Workflow', description: 'All at once.', category: 'workflow' },
  { swarm_type: 'MultiAgentRouter', name: 'Multi Agent Router', description: 'Route to the best agent.', category: 'routing' },
  { swarm_type: 'GroupChat', name: 'Group Chat', description: 'Agents talk it out.', category: 'collaboration' },
];

test.describe('Swarm catalog category filters', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/swarms*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          swarm_types_metadata: SWARM_METADATA,
          timestamp: '2026-01-01T00:00:00Z',
        }),
      });
    });
  });

  const chips = (page: import('@playwright/test').Page) =>
    page.getByRole('group', { name: 'Filter by category' });

  test('chips carry per-category counts and filter the grid', async ({ page }) => {
    await page.goto('/swarms');

    const filters = chips(page);
    await expect(filters.getByRole('button', { name: /^All/ })).toContainText('4');
    await expect(filters.getByRole('button', { name: /^Workflow/ })).toContainText('2');
    await expect(filters.getByRole('button', { name: /^Routing/ })).toContainText('1');

    await expect(page.getByText('4 of 4')).toBeVisible();

    await filters.getByRole('button', { name: /^Routing/ }).click();
    await expect(page.getByText('1 of 4')).toBeVisible();
    await expect(page.getByText('Multi Agent Router')).toBeVisible();
    await expect(page.getByText('Group Chat')).toBeHidden();
  });

  test('clicking the active chip clears it, and so does All', async ({ page }) => {
    await page.goto('/swarms');
    const filters = chips(page);

    await filters.getByRole('button', { name: /^Workflow/ }).click();
    await expect(page.getByText('2 of 4')).toBeVisible();

    // Same chip again toggles off
    await filters.getByRole('button', { name: /^Workflow/ }).click();
    await expect(page.getByText('4 of 4')).toBeVisible();

    await filters.getByRole('button', { name: /^Routing/ }).click();
    await expect(page.getByText('1 of 4')).toBeVisible();
    await filters.getByRole('button', { name: /^All/ }).click();
    await expect(page.getByText('4 of 4')).toBeVisible();
  });

  test('filter and search compose, and the count reflects both', async ({ page }) => {
    await page.goto('/swarms');

    await chips(page).getByRole('button', { name: /^Workflow/ }).click();
    await expect(page.getByText('2 of 4')).toBeVisible();

    await page.getByPlaceholder('Search swarm types…').fill('concurrent');
    await expect(page.getByText('1 of 4')).toBeVisible();
    await expect(page.getByText('Concurrent Workflow')).toBeVisible();
    await expect(page.getByText('Sequential Workflow')).toBeHidden();
  });

  test('the selection round-trips through the URL', async ({ page }) => {
    await page.goto('/swarms');
    await chips(page).getByRole('button', { name: /^Routing/ }).click();
    await expect(page).toHaveURL(/[?&]category=routing/);

    // A shared link restores the filter
    await page.goto('/swarms?category=workflow');
    await expect(page.getByText('2 of 4')).toBeVisible();
    await expect(
      chips(page).getByRole('button', { name: /^Workflow/ })
    ).toHaveAttribute('aria-pressed', 'true');
  });

  test('an unknown ?category= is ignored rather than silently showing Auto', async ({ page }) => {
    await page.goto('/swarms?category=nonsense');
    await expect(page.getByText('4 of 4')).toBeVisible();
    await expect(
      chips(page).getByRole('button', { name: /^All/ })
    ).toHaveAttribute('aria-pressed', 'true');
  });
});
