import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { atDen } from '../fixtures/den.ts';
import { sliceGame } from '../fixtures/game.ts';
import { lessonAt } from '../fixtures/lesson.ts';
import { button, dialog, goBack, heading, settled } from './helpers.ts';
import { hudOf, saveNow, start, taskOf } from './steering.ts';
import { test } from './test.ts';

const pauseOf = (page: Page) => dialog(page, 'Pause');
/** In the browser history something else lies before the game. */
async function startAfter(page: Page, state = atDen(9, 600)) {
  await page.goto('about:blank');
  await start(page, state);
}

test('the way back never ends a running game, however often it is used', async ({ page }) => {
  await startAfter(page);
  const pause = pauseOf(page);
  // Nothing has been pressed in the game yet.
  await goBack(page);
  await expect(pause).toBeVisible();
  await goBack(page);
  await expect(pause).toBeHidden();
  for (let round = 0; round < 6; round += 1) {
    // Somebody plays on, and another finger comes in from the edge.
    await page.keyboard.press('KeyW');
    await goBack(page);
    await expect(pause).toBeVisible();
    await goBack(page);
    await expect(pause).toBeHidden();
  }
  await expect(hudOf(page)).toContainText('Tag 9');
  await page.keyboard.press('KeyW');
  // Without any press in between the browser has nothing left at some time. Before that the
  // pause menu has come up twice.
  for (let round = 0; round < 3; round += 1) await goBack(page);
  await expect(pause).toBeVisible();
});

test('each window and page over the game closes by itself', async ({ page }) => {
  await startAfter(page, lessonAt('report'));
  await page.keyboard.press('KeyE');
  const talk = dialog(page, 'Birkenfeder');
  await expect(talk).toBeVisible();
  await goBack(page);
  await expect(talk).toBeHidden();

  await page.keyboard.press('KeyI');
  const bag = dialog(page, 'Dein Beutel');
  await expect(bag).toBeVisible();
  await goBack(page);
  await expect(bag).toBeHidden();
  await expect(hudOf(page)).toBeFocused();

  // The settings are a page of their own and lead back to the pause menu.
  await page.keyboard.press('Escape');
  const pause = pauseOf(page);
  await settled(page);
  await pause.getByRole('button', { name: 'Einstellungen' }).click();
  await expect(heading(page, 'Einstellungen')).toBeVisible();
  await goBack(page);
  await expect(pause).toBeVisible();

  // Only the question goes, the menu below it stays.
  await settled(page);
  await pause.getByRole('button', { name: 'Hauptmenü' }).click();
  const question = dialog(page, 'Ohne Speichern beenden?');
  await expect(question).toBeVisible();
  await goBack(page);
  await expect(question).toBeHidden();
  await expect(pause).toBeVisible();
});

test('the browser asks before unsaved play is lost, and only then', async ({ page }) => {
  await start(page, sliceGame());
  const asked: string[] = [];
  page.on('dialog', (question) => {
    asked.push(question.type());
    void (asked.length === 1 ? question.dismiss() : question.accept());
  });
  await page.keyboard.down('ArrowRight');
  await expect(taskOf(page).locator('.step.done')).not.toHaveCount(0);
  await page.keyboard.up('ArrowRight');
  await page.evaluate(() => {
    location.reload();
  });
  await expect.poll(() => asked).toEqual(['beforeunload']);
  // The game goes on as if nothing had happened.
  await expect(hudOf(page)).toBeVisible();
  // Firefox takes the focus away for its question, and sooner or later the game pauses by itself.
  await expect(async () => {
    if (!(await pauseOf(page).isVisible())) await page.keyboard.press('Escape');
    await expect(pauseOf(page)).toBeVisible({ timeout: 1000 });
  }).toPass();
  await saveNow(page);
  await page.reload();
  await expect(button(page, 'Fortsetzen')).toBeEnabled();
  expect(asked).toEqual(['beforeunload']);
});

test('after a game the way back leads out of the page and never into old pages', async ({
  page,
}) => {
  await startAfter(page);
  await page.keyboard.press('KeyW');
  await page.keyboard.press('Escape');
  const pause = pauseOf(page);
  await settled(page);
  await pause.getByRole('button', { name: 'Hauptmenü' }).click();
  await settled(page);
  await button(page, 'Beenden').click();
  await expect(heading(page, 'Clan-Katzen')).toBeVisible();
  await button(page, 'Einstellungen').click();
  await settled(page);
  await button(page, 'Zurück').click();
  await expect(heading(page, 'Clan-Katzen')).toBeVisible();

  await button(page, 'Mitwirkende').click();
  await expect(heading(page, 'Mitwirkende')).toBeVisible();
  await goBack(page);
  await expect(heading(page, 'Clan-Katzen')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL('about:blank');
});
