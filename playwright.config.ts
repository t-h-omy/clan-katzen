import { defineConfig, devices } from '@playwright/test';
import { normalizeBase } from './scripts/base-path.ts';

const base = normalizeBase(process.env['BASE_PATH']);
const built = `http://127.0.0.1:4173${base}`;
const dev = `http://127.0.0.1:5173${base}`;
/** Need the dev server. */
const devSpecs = /(strict-mode|storage-dev)\.spec\.ts/;

export default defineConfig({
  testDir: 'tests/e2e',
  // The game only moves while it draws, and software rendering draws few pictures.
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    locale: 'de-DE',
    // The CI may not upload a trace (docs/planning/DEPLOYMENT.md), and writing one for every test
    // costs more time than many of the tests.
    trace: process.env['CI'] ? 'off' : 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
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
      testIgnore: devSpecs,
      use: { ...devices['Desktop Chrome'], baseURL: built },
    },
    {
      name: 'firefox',
      testIgnore: devSpecs,
      use: { ...devices['Desktop Firefox'], baseURL: built },
    },
    {
      name: 'webkit',
      testIgnore: devSpecs,
      use: { ...devices['Desktop Safari'], baseURL: built },
    },
    {
      name: 'dev',
      testMatch: devSpecs,
      use: { ...devices['Desktop Chrome'], baseURL: dev },
    },
  ],
});
