import { expect, test } from '@playwright/test';
import { login, switchRole } from './helpers';

test.describe('authentication', () => {
  test('rejects wrong credentials without revealing which field was wrong', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email', { exact: true }).fill('aarav@wellsphere.dev');
    await page.getByLabel('Password', { exact: true }).fill('Wrong-pass1');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText(/incorrect email or password/i)).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('member signs in, session survives a reload, and signs out', async ({ page }) => {
    await login(page, 'aarav@wellsphere.dev');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(/\/app/);
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto('/app');
    await expect(page).toHaveURL(/\/login/);
  });

  test('protected routes redirect anonymous visitors to login', async ({ page }) => {
    await page.goto('/app/workouts');
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe('roles', () => {
  test('a single-role member cannot open other dashboards', async ({ page }) => {
    await login(page, 'aarav@wellsphere.dev');
    await page.goto('/app/admin');
    await expect(page).toHaveURL(/\/app$/);
    await page.goto('/app/trainer/clients');
    await expect(page).toHaveURL(/\/app$/);
  });

  test('a gym owner switches between member and gym dashboards on one account', async ({ page }) => {
    await login(page, 'vikram@wellsphere.dev');
    await switchRole(page, 'Gym Owner');
    await expect(page).toHaveURL(/\/app\/gym/);
    await expect(page.getByText(/total members/i).first()).toBeVisible();
    await switchRole(page, 'Member');
    await expect(page).toHaveURL(/\/app$/);
  });

  test('the API refuses admin data to an authenticated non-admin calling it directly', async ({ page }) => {
    await login(page, 'arjun@wellsphere.dev');
    const status = await page.evaluate(async () => {
      const headers = { 'X-WellSphere-Client': 'web' };
      const refresh = await fetch('/api/v1/auth/refresh', { method: 'POST', headers, credentials: 'include' });
      const { data } = await refresh.json();
      const res = await fetch('/api/v1/admin/dashboard', { headers: { ...headers, Authorization: `Bearer ${data.accessToken}` } });
      return res.status;
    });
    expect(status).toBe(403);
  });
});
