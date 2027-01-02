import type { Page } from '@playwright/test';
// Not the one of the other tests: here pages throw on purpose.
import { expect, test } from '@playwright/test';
import { atDen } from '../fixtures/den.ts';
import { button, heading, settled } from './helpers.ts';
import { hudOf, pictured, runOn, start } from './steering.ts';
import { thrownIn } from './test.ts';

const STUMBLED = 'Hoppla, gestolpert!';

/** So many calls of this function from now on throw. */
const breakNext = (page: Page, what: 'rules' | 'picture' | 'sound' | 'screen', times: number) =>
  page.evaluate(
    ([part, count]) => {
      const owner = {
        rules: Math,
        picture: WebGLRenderingContext.prototype,
        sound: BaseAudioContext.prototype,
        screen: Date.prototype,
      }[part] as unknown as Record<string, (...args: unknown[]) => unknown>;
      const name = {
        ...{ rules: 'hypot', picture: 'drawArrays' },
        ...{ sound: 'createBufferSource', screen: 'toLocaleString' },
      }[part];
      const real = owner[name];
      let left = count;
      owner[name] = function (...args) {
        left -= 1;
        if (left >= 0) throw new Error(`${part} broken on purpose`);
        return real?.apply(this, args);
      };
    },
    [what, times] as const,
  );

test('an error in the rules leads back to the last save instead of freezing', async ({
  page,
  context,
}) => {
  const thrown = thrownIn(context);
  await start(page, atDen(3, 600));
  await breakNext(page, 'rules', 1);
  await expect(heading(page, STUMBLED)).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('rules broken on purpose');
  await expect(hudOf(page)).toBeHidden();
  await settled(page);
  await button(page, 'Letzten Speicherpunkt laden').click();
  await expect(hudOf(page)).toBeFocused();
  await expect(hudOf(page)).toContainText('10:0');
  await runOn(page, 1000);
  await expect(heading(page, STUMBLED)).toBeHidden();
  expect(thrown).toHaveLength(1);
});

test('after such an error the main menu is open as well', async ({ page }) => {
  await start(page, atDen(3, 600));
  await breakNext(page, 'rules', 1);
  await expect(heading(page, STUMBLED)).toBeVisible();
  await settled(page);
  await button(page, 'Zum Hauptmenü').click();
  await expect(heading(page, 'Clan-Katzen')).toBeVisible();
  await settled(page);
  await button(page, 'Fortsetzen').click();
  await expect(hudOf(page)).toBeFocused();
});

test('a picture that fails is left out, and the game goes on', async ({ page, context }) => {
  const thrown = thrownIn(context);
  await start(page, atDen(3, 600));
  await breakNext(page, 'picture', 1);
  await expect.poll(() => thrown.length).toBe(1);
  await runOn(page, 1000);
  await expect(hudOf(page)).toBeVisible();
  await expect(heading(page, STUMBLED)).toBeHidden();
  expect(thrown).toHaveLength(1);
});

test('without any picture the page offers a new start, and nothing is lost', async ({ page }) => {
  await start(page, atDen(3, 600));
  await breakNext(page, 'picture', 1e9);
  await expect(heading(page, STUMBLED)).toBeVisible();
  await settled(page);
  await button(page, 'Seite neu laden').click();
  await expect(heading(page, 'Clan-Katzen')).toBeVisible();
  await button(page, 'Fortsetzen').click();
  await expect(hudOf(page)).toBeFocused();
  await pictured(page);
});

test('without sound the game goes on', async ({ page, context }) => {
  const thrown = thrownIn(context);
  await start(page, atDen(3, 600));
  await breakNext(page, 'sound', 1e9);
  // Each paw that touches the ground would be heard.
  await page.keyboard.down('KeyA');
  await expect.poll(() => thrown.length).toBeGreaterThan(0);
  await expect(button(page, /Schülerbau ansehen/)).toBeHidden();
  await page.keyboard.up('KeyA');
  await expect(heading(page, STUMBLED)).toBeHidden();
});

test('an error in a page of the menu leaves no empty page behind', async ({ page }) => {
  await start(page, atDen(3, 600));
  await page.reload();
  await expect(heading(page, 'Clan-Katzen')).toBeVisible();
  await breakNext(page, 'screen', 1e9);
  await button(page, 'Spielstände').click();
  await expect(heading(page, STUMBLED)).toBeVisible();
  await settled(page);
  await button(page, 'Seite neu laden').click();
  await expect(heading(page, 'Clan-Katzen')).toBeVisible();
});
