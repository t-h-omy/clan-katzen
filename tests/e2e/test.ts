import { expect, test as base } from '@playwright/test';

/**
 * Every browser test also fails if the page has thrown anything. The screen around the game
 * goes on after an error in the world, so looking at the screen alone would miss it.
 */
export const test = base.extend<{ quiet: undefined }>({
  quiet: [
    async ({ page }, use) => {
      const thrown: string[] = [];
      page.on('pageerror', (error) => {
        thrown.push(error.stack ?? String(error));
      });
      await use(undefined);
      expect(thrown).toEqual([]);
    },
    { auto: true },
  ],
});
