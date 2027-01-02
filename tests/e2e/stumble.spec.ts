import type { Page } from '@playwright/test';
// Not the one of the other tests: here pages throw on purpose.
import { expect, test } from '@playwright/test';
import { atDen } from '../fixtures/den.ts';
import { button, goBack, heading, holdStorage, settled } from './helpers.ts';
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

test('the way back of the browser leads from such an error to the menu, step by step', async ({
  page,
}) => {
  await page.goto('about:blank');
  await start(page, atDen(3, 600));
  await breakNext(page, 'rules', 1);
  await expect(heading(page, STUMBLED)).toBeVisible();
  await goBack(page);
  await expect(heading(page, STUMBLED)).toBeHidden();
  await expect(heading(page, 'Clan-Katzen')).toBeVisible();
  await button(page, 'Mitwirkende').click();
  await expect(heading(page, 'Mitwirkende')).toBeVisible();
  await goBack(page);
  await expect(heading(page, 'Clan-Katzen')).toBeVisible();
});

test('while the last save is loading, only what was pressed last counts', async ({ page }) => {
  await start(page, atDen(3, 600));
  const visits = () => page.evaluate(() => history.length);
  const title = heading(page, 'Clan-Katzen');
  /** After an error two presses ask for the last save, and the storage does not answer yet. */
  const askTwice = async () => {
    await breakNext(page, 'rules', 1);
    await expect(heading(page, STUMBLED)).toBeVisible();
    await settled(page);
    const before = await visits();
    const letGo = await holdStorage(page);
    await button(page, 'Letzten Speicherpunkt laden').click();
    await settled(page);
    await button(page, 'Letzten Speicherpunkt laden').click();
    await settled(page);
    return { before, letGo };
  };

  // Both start one game.
  const first = await askTwice();
  await first.letGo();
  await expect(hudOf(page)).toBeFocused();
  await page.waitForTimeout(1000);
  expect(await visits()).toBe(first.before + 1);

  // Whoever goes to the menu stays there.
  const second = await askTwice();
  await button(page, 'Zum Hauptmenü').click();
  await second.letGo();
  await expect(title).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(title).toBeVisible();
  await expect(hudOf(page)).toHaveCount(0);
  await button(page, 'Fortsetzen').click();
  await expect(hudOf(page)).toBeFocused();

  // Whoever goes on from there is not forgotten.
  const third = await askTwice();
  await button(page, 'Zum Hauptmenü').click();
  await settled(page);
  await button(page, 'Fortsetzen').click();
  await settled(page);
  await third.letGo();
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
