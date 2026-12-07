import { defineConfig, devices } from '@playwright/test';
import { ADMIN_URL, STORE_URL } from './support/env';

const ci = !!process.env['CI'];

/**
 * E2E tests run against RUNNING apps and a RUNNING backend (gateway + all services + message
 * broker, with seeded users). Nothing is started here. Paths are relative to this folder.
 */
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.e2e.ts',
  outputDir: './test-results',
  globalSetup: './global-setup.ts',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  workers: ci ? 1 : undefined,
  reporter: [
    ['list'],
    ['junit', { outputFile: './results/junit.xml' }],
    ['html', { outputFolder: './playwright-report', open: 'never' }],
  ],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'store',
      testDir: './tests/store',
      use: { ...devices['Desktop Chrome'], baseURL: STORE_URL },
    },
    {
      name: 'admin',
      testDir: './tests/admin',
      use: { ...devices['Desktop Chrome'], baseURL: ADMIN_URL },
    },
  ],
});
