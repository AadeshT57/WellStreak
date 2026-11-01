import { expect, test } from '@playwright/test';
import { login, switchRole } from './helpers';

test.describe('member workflows', () => {
  test('logs a workout and sees it in history', async ({ page }) => {
    const title = `E2E session ${Date.now()}`;
    await login(page, 'priya@wellstreak.dev');
    await page.goto('/app/workouts');
    await page.getByRole('button', { name: /log workout/i }).first().click();
    await page.getByLabel(/title/i).fill(title);
    await page.getByRole('button', { name: /save workout/i }).click();
    await expect(page.getByText(title)).toBeVisible();
  });

  test('discovers verified gyms only', async ({ page }) => {
    await login(page, 'rohan@wellstreak.dev');
    await page.goto('/app/discover');
    await expect(page.getByText(/iron temple|pulse fitness/i).first()).toBeVisible();
    // Meera's gym is still pending verification and must not be listed.
    await expect(page.getByText('Zen Strength Studio')).toHaveCount(0);
  });
});

test.describe('admin', () => {
  test('administrator sees the review queue', async ({ page }) => {
    await login(page, 'admin@wellstreak.dev', 'Admin@123456');
    await switchRole(page, 'Administrator');
    await expect(page).toHaveURL(/\/app\/admin/);
    await page.goto('/app/admin/gyms?status=pending');
    await expect(page.getByRole('heading', { name: 'Gyms' })).toBeVisible();
  });
});
