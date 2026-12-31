import { expect, test } from '@playwright/test';
import { atDen } from '../fixtures/den.ts';
import {
  button,
  importSave,
  misfits,
  overlaps,
  pressEarly,
  saveOf,
  SCALES,
  setScale,
  settled,
  SIZES,
  unreachable,
} from './helpers.ts';

test('a double click or a double Enter only opens the den', async ({ page }) => {
  await importSave(page, await saveOf(atDen(9, 21 * 60)));
  await button(page, 'Laden, Platz 1').click();
  const prompt = button(page, /Schülerbau ansehen/);
  await expect(prompt).toBeVisible();
  const den = page.getByRole('dialog', { name: 'Schülerbau' });
  const night = den.getByRole('button', { name: 'Bis zum Morgen schlafen' });
  await page.keyboard.press('KeyE');
  const box = await night.boundingBox();
  const screen = page.viewportSize();
  if (!box || !screen) throw new Error('the night cannot be chosen');
  await page.keyboard.press('Escape');
  await expect(den).toBeHidden();

  // The den lies in the middle of the world. This button covers it or appears close by.
  const x = Math.min(Math.max(screen.width / 2, box.x + 8), box.x + box.width - 8);
  const y = Math.min(Math.max(screen.height / 2, box.y + 8), box.y + box.height - 8);
  await expect(async () => {
    // The world takes no click before its first picture.
    await page.mouse.click(x, y);
    await expect(den).toBeVisible({ timeout: 1000 });
  }).toPass();
  await pressEarly(den, () => page.mouse.click(x, y));
  await settled(page);
  await expect(den).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(prompt).toBeVisible();

  await prompt.focus();
  await page.keyboard.press('Enter');
  await expect(den).toBeVisible();
  await pressEarly(den, () => page.keyboard.press('Enter'));
  await settled(page);
  await expect(den).toBeVisible();
  await night.click();
  await expect(page.getByRole('dialog', { name: 'Ausgeschlafen' })).toBeVisible();
});

test('the pause menu starts on its first choice and gives the focus back to the game', async ({
  page,
}) => {
  await importSave(page, await saveOf(atDen(9, 21 * 60)));
  await button(page, 'Laden, Platz 1').click();
  const hud = page.getByRole('main', { name: 'Mondpfote', exact: true });
  await expect(hud).toBeFocused();
  await page.keyboard.press('Escape');
  const pause = page.getByRole('dialog', { name: 'Pause' });
  const resume = pause.getByRole('button', { name: 'Fortsetzen' });
  await expect(resume).toBeFocused();
  await settled(page);
  await pause.getByRole('button', { name: 'Einstellungen' }).click();
  await settled(page);
  await button(page, 'Zurück').click();
  await expect(resume).toBeFocused();
  await settled(page);
  await page.keyboard.press('Enter');
  await expect(pause).toBeHidden();
  await expect(hud).toBeFocused();
});

test.describe('in the game', () => {
  test.use({ hasTouch: true });

  for (const [width, height] of SIZES) {
    test(`everything fits and can be reached at ${String(width)}×${String(height)}`, async ({
      page,
    }) => {
      // Four scales with software rendering.
      test.setTimeout(180_000);
      await page.setViewportSize({ width, height });
      const check = async (where: string) => {
        expect(await misfits(page), where).toEqual([]);
        expect(await overlaps(page), where).toEqual([]);
        expect(await unreachable(page), where).toEqual([]);
      };
      const state = atDen(9, 21 * 60);
      const name = 'Schwarzwaldnebelpfote';
      Object.assign(state.player, {
        prefix: 'Schwarzwaldnebel',
        apprenticeName: name,
        currentName: name,
      });
      await importSave(page, await saveOf(state));
      await expect(page.getByText('Platz 1 wurde importiert.')).toBeVisible();

      for (const scale of SCALES) {
        await setScale(page, scale);
        await page.goto('./');
        await button(page, 'Fortsetzen').click();
        await expect(button(page, /Schülerbau ansehen/)).toBeVisible();
        await check(`HUD at ${String(scale)} %`);

        for (const [key, title] of [
          ['KeyM', 'Karte'],
          ['KeyE', 'Schülerbau'],
          ['Escape', 'Pause'],
        ] as const) {
          await page.keyboard.press(key);
          const panel = page.getByRole('dialog', { name: title });
          await expect(panel).toBeVisible();
          if (key === 'KeyM') {
            // The map opens where the cat is, large enough to look around.
            const map = await panel.getByRole('group').evaluate((element) => {
              const box = element.getBoundingClientRect();
              const cat = element.querySelector('.map-cat')?.getBoundingClientRect();
              const isInside =
                cat !== undefined &&
                cat.left > box.left &&
                cat.right < box.right &&
                cat.top > box.top &&
                cat.bottom < box.bottom;
              return { isInside, height: box.height };
            });
            expect(map.isInside).toBe(true);
            expect(map.height).toBeGreaterThan(height * 0.4);
          }
          // Even where the choices scroll. The browser would start on the scroller.
          if (key === 'Escape') await expect(button(page, 'Fortsetzen')).toBeFocused();
          await check(`${title} at ${String(scale)} %`);
          await page.keyboard.press('Escape');
          await expect(panel).toBeHidden();
        }

        // The first touch brings the touch controls and in portrait a hint below it.
        await page.touchscreen.tap(width / 2, height * 0.35);
        await expect(page.locator('.stick')).toBeVisible();
        await check(`touch at ${String(scale)} %`);
        if (height > width) await button(page, 'Trotzdem spielen').tap();
        await expect(page.locator('.turn-hint')).toBeHidden();
        await check(`touch without the hint at ${String(scale)} %`);
      }
    });
  }
});
