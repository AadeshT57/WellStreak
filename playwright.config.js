import { defineConfig, devices } from '@playwright/test';

const isCI = Boolean(process.env.CI);
const frontendPort = Number(process.env.E2E_FRONTEND_PORT || 5174);
const backendPort = Number(process.env.E2E_BACKEND_PORT || 5050);
const frontendURL = `http://localhost:${frontendPort}`;
const baseURL = process.env.E2E_BASE_URL || frontendURL;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : [
        {
          command: 'node e2e/support/start-backend.mjs',
          url: `http://localhost:${backendPort}/api/v1/health`,
          timeout: 180_000,
          reuseExistingServer: !isCI,
          stdout: 'pipe',
          env: {
            E2E_BACKEND_PORT: String(backendPort),
            E2E_CLIENT_URL: frontendURL,
          },
        },
        {
          command: `npm run dev --prefix frontend -- --port ${frontendPort} --strictPort`,
          url: frontendURL,
          timeout: 120_000,
          reuseExistingServer: !isCI,
          env: { VITE_API_PROXY_TARGET: `http://localhost:${backendPort}` },
        },
      ],
});
