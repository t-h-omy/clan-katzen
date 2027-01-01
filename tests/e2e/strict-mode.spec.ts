import { expect } from '@playwright/test';
import { watchFrameDrivers } from './frames.ts';
import { test } from './test.ts';

test('strict remount in development keeps one canvas and one frame driver', async ({ page }) => {
  const sample = await watchFrameDrivers(page);
  await page.goto('./');
  await expect(page.locator('canvas')).toHaveCount(1);
  expect((await sample()).most).toBe(1);
  await expect(page.locator('canvas')).toHaveCount(1);
});
