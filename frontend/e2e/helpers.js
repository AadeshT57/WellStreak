import { expect } from '@playwright/test';

export const DEMO_PASSWORD = 'Demo@12345';

export async function login(page, email, password = DEMO_PASSWORD) {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/app/);
}

/** Opens the role switcher (sidebar on desktop, "More" sheet on mobile) and picks a role. */
export async function switchRole(page, label) {
  const more = page.getByRole('button', { name: 'More' });
  if (await more.isVisible().catch(() => false)) await more.click();
  await page.getByRole('button', { name: 'Switch role' }).first().click();
  await page.getByRole('menuitem', { name: label }).click();
}
