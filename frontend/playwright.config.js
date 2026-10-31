import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against the real stack: the Vite dev server (started here) proxies /api to
 * the Express API on :5000, which must be running against a seeded development database:
 *
 *   cd backend && npm run seed && npm run dev
 *   cd frontend && npx playwright install chromium && npm run test:e2e
 *
 * Set E2E_BASE_URL to run against a deployed preview instead (the web server is then skipped).
 */
const baseURL = process.env.E2E_BASE_URL || 'http://localhost:5173';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: 'npm run dev', url: baseURL, reuseExistingServer: true, timeout: 60_000 },
});
