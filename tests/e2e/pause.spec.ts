import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { atDen } from '../fixtures/den.ts';
import { button } from './helpers.ts';
import { cover, saveNow, stands, startWalk, timeJumps, uncover, walks } from './steering.ts';
import { test } from './test.ts';

/** Two minutes. In the last second there are frames, as in a window that is only covered. */
async function twoMinutes(page: Page, jump: (ms: number) => Promise<void>) {
  await jump(119_000);
  await page.waitForTimeout(1000);
}

test('two hidden minutes under nested pauses change nothing', async ({ page }) => {
  const jump = await timeJumps(page);
  const state = atDen(9, 21 * 60);
  Object.assign(state.player, { hunger: 40, energy: 40, stamina: 50 });
  await startWalk(page, 'click', state);
  await page.keyboard.down('KeyW');
  await walks(page, 'north');
  await page.keyboard.press('Escape');
  const before = await saveNow(page);
  await button(page, 'Einstellungen').click();
  await cover(page);
  await twoMinutes(page, jump);
  await uncover(page);
  // Settings and pause menu each stay until the player closes them.
  await page.keyboard.press('Escape');
  expect(await saveNow(page)).toEqual(before);

  await page.keyboard.press('Escape');
  await page.keyboard.down('KeyW');
  await stands(page);
  await page.keyboard.press('Escape');
  const after = await saveNow(page);
  expect(after.player.pos).toEqual(before.player.pos);
  // The game goes on from here and makes up for nothing. Two minutes are 2400 steps.
  const steps = after.world.activeStep - before.world.activeStep;
  expect(steps).toBeGreaterThan(0);
  expect(steps).toBeLessThan(600);
});

test('a covered game waits for the player and forgets the held key', async ({ page }) => {
  const jump = await timeJumps(page);
  await startWalk(page);
  const away = page.getByRole('dialog', { name: 'Das Spiel wartet' });
  const readings = () => page.locator('.hud-status, .hud-time, .goal').allInnerTexts();
  for (const back of ['Enter', 'Escape']) {
    await page.keyboard.down('KeyW');
    await walks(page, 'north');
    await cover(page);
    await expect(away).toBeVisible();
    const before = await readings();
    await twoMinutes(page, jump);
    await uncover(page);
    await expect(button(page, 'Weiterspielen')).toBeFocused();
    expect(await readings()).toEqual(before);
    await page.keyboard.press(back);
    await expect(away).toBeHidden();
    await page.keyboard.down('KeyW');
    await stands(page);
    await page.keyboard.up('KeyW');
    await page.keyboard.down('KeyS');
    await walks(page, 'south');
    await page.keyboard.up('KeyS');
  }
});
