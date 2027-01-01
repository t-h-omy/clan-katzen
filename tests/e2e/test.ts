import type { BrowserContext } from '@playwright/test';
import { expect, test as base } from '@playwright/test';

/** What any tab of this browser window throws from now on. */
export function thrownIn(context: BrowserContext): readonly string[] {
  const thrown: string[] = [];
  context.on('weberror', (found) => {
    const error = found.error();
    thrown.push(error.stack ?? String(error));
  });
  return thrown;
}

/**
 * Every browser test also fails if a page has thrown anything. The screen around the game
 * goes on after an error in the world, so looking at the screen alone would miss it.
 */
export const test = base.extend<{ quiet: undefined }>({
  quiet: [
    async ({ context }, use) => {
      const thrown = thrownIn(context);
      await use(undefined);
      expect(thrown).toEqual([]);
    },
    { auto: true },
  ],
});
