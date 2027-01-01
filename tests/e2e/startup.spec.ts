import { expect } from '@playwright/test';
import { watchFrameDrivers } from './frames.ts';
import { test } from './test.ts';

test('the build starts with one canvas, one frame driver and local files only', async ({
  page,
  baseURL,
}) => {
  const errors: string[] = [];
  const outside: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    // WebKit ignores this viewport key, Android needs it for the open keyboard.
    if (message.text().startsWith('Viewport argument key "interactive-widget"')) return;
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('request', (request) => {
    if (!/^(data|blob):/.test(request.url()) && !request.url().startsWith(baseURL ?? '')) {
      outside.push(request.url());
    }
  });
  const sample = await watchFrameDrivers(page);

  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Clan-Katzen' })).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(1);

  expect((await sample()).most).toBe(1);
  expect(errors).toEqual([]);
  expect(outside).toEqual([]);
});

test('missing files answer 404 instead of the start page', async ({ request }) => {
  expect((await request.get('./assets/missing.js')).status()).toBe(404);
});
