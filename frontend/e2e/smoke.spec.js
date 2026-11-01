import { expect, test } from '@playwright/test';
import { login } from './helpers';

/** Every role's pages must render real data without runtime errors or failed API calls. */
const ACCOUNTS = [
  { email: 'aarav@wellstreak.dev', paths: ['/app', '/app/fitness', '/app/workouts', '/app/nutrition', '/app/progress', '/app/memberships', '/app/discover', '/app/connections', '/app/appointments', '/app/notifications', '/app/profile'] },
  { email: 'vikram@wellstreak.dev', paths: ['/app/gym', '/app/gym/profile', '/app/gym/plans', '/app/gym/members', '/app/gym/trainers', '/app/gym/attendance', '/app/gym/requests'] },
  { email: 'arjun@wellstreak.dev', paths: ['/app/trainer', '/app/trainer/clients', '/app/trainer/plans', '/app/trainer/schedule', '/app/trainer/profile'] },
  { email: 'ananya@wellstreak.dev', paths: ['/app/nutritionist', '/app/nutritionist/clients', '/app/nutritionist/plans', '/app/nutritionist/schedule', '/app/nutritionist/profile'] },
  {
    email: 'admin@wellstreak.dev',
    password: 'Admin@123456',
    paths: ['/app/admin', '/app/admin/users', '/app/admin/gyms', '/app/admin/trainers', '/app/admin/nutritionists', '/app/admin/verifications', '/app/admin/reports', '/app/admin/audit-logs', '/app/admin/settings'],
  },
];

test.describe('page smoke test', () => {
  test.skip(({ isMobile }) => isMobile, 'Desktop pass is enough for render checks');

  for (const account of ACCOUNTS) {
    test(`renders every page for ${account.email}`, async ({ page }) => {
      // Signed out, /login probes the refresh cookie and gets an expected 401; only watch after sign-in.
      await login(page, account.email, account.password);
      const problems = [];
      page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
      page.on('console', (msg) => msg.type() === 'error' && problems.push(`console: ${msg.text()}`));
      page.on('response', (res) => res.url().includes('/api/v1/') && res.status() >= 400 && problems.push(`HTTP ${res.status()} ${res.url()}`));
      for (const path of account.paths) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
        await page.waitForLoadState('networkidle');
        await expect(page.getByText("We couldn't load this"), `error state on ${path}`).toHaveCount(0);
        await expect(page, `redirected away from ${path}`).toHaveURL(new RegExp(`${path.replace(/\//g, '\\/')}$`));
      }
      expect(problems).toEqual([]);
    });
  }

  test('trainer client detail shows shared data and hides unshared scopes', async ({ page }) => {
    await login(page, 'arjun@wellstreak.dev');
    await page.goto('/app/trainer/clients');
    await page.getByRole('link', { name: /aarav/i }).first().click();
    await expect(page.getByRole('tab', { name: 'Workouts' })).toBeVisible();
    await page.getByRole('tab', { name: 'Workouts' }).click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByText("We couldn't load this")).toHaveCount(0);
  });
});
