import { defineConfig, devices } from '@playwright/test';
import { normalizeBase } from './scripts/base-path.ts';

const base = normalizeBase(process.env['BASE_PATH']);
const built = `http://127.0.0.1:4173${base}`;
const dev = `http://127.0.0.1:5173${base}`;
const strictSpec = /strict-mode\.spec\.ts/;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { locale: 'de-DE', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  // Existing servers are never reused, so a run cannot test a stale build.
  webServer: [
    {
      command: 'npm run preview -- --host 127.0.0.1 --port 4173',
      url: built,
      reuseExistingServer: false,
    },
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 5173 --strictPort',
      url: dev,
      reuseExistingServer: false,
    },
  ],
  projects: [
    {
      name: 'chromium',
      testIgnore: strictSpec,
      use: { ...devices['Desktop Chrome'], baseURL: built },
    },
    {
      name: 'firefox',
      testIgnore: strictSpec,
      use: { ...devices['Desktop Firefox'], baseURL: built },
    },
    {
      name: 'webkit',
      testIgnore: strictSpec,
      use: { ...devices['Desktop Safari'], baseURL: built },
    },
    {
      name: 'strict-dev',
      testMatch: strictSpec,
      use: { ...devices['Desktop Chrome'], baseURL: dev },
    },
  ],
});
