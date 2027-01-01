import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { content } from '../../src/game/content/index.ts';
import type { GameState } from '../../src/game/core/state.ts';
import { atDen } from '../fixtures/den.ts';
import { lay } from '../fixtures/game.ts';
import { button, importSave, saveOf, settled } from './helpers.ts';
import { atOnce, hudOf, middle, pictured, spotOf, startWalk } from './steering.ts';
import { test } from './test.ts';

const promptOf = (page: Page) => page.locator('.prompt');
const carries = (page: Page, count: number) =>
  expect(hudOf(page)).toContainText(`Beute ${String(count)}/4`);

async function start(page: Page, state: GameState, by: 'click' | 'tap' = 'click') {
  await importSave(page, await saveOf(state));
  await button(page, 'Laden, Platz 1')[by]();
  await expect(hudOf(page)).toBeFocused();
  await pictured(page);
}
/** A mouse and a frog in reach, away from every place. The mouse is closer. */
function betweenTwo() {
  const state = atDen(9, 600);
  state.player.pos = { zone: 'camp', x: 24, y: 20 };
  const mouse = lay(state, 'mouse', { x: 0.7, y: 0.3 }).pos;
  lay(state, 'frog', { x: 0.7, y: -0.7 });
  return { state, mouse };
}
/** The pile is in reach, and a mouse lies on this side of it. */
function besidePile() {
  const state = atDen(9, 600, 'pile');
  const pile = content.pois.find(({ id }) => id === 'pile');
  if (!pile) throw new Error('no pile');
  const { x, y } = state.player.pos;
  const by = { x: (pile.x - x) * 0.4, y: (pile.y - y) * 0.4 };
  return { state, mouse: lay(state, 'mouse', by).pos };
}

test('a press keeps its target while another key takes it and the button goes on', async ({
  page,
}) => {
  const { state, mouse } = betweenTwo();
  await start(page, state);
  await expect(promptOf(page)).toContainText('Maus aufnehmen');
  for (const at of [await middle(promptOf(page)), await spotOf(page, state, mouse)]) {
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.keyboard.press('KeyE');
    await expect(promptOf(page)).toContainText('Frosch aufnehmen');
    await page.mouse.up();
    await settled(page);
    await carries(page, 1);
    await expect(promptOf(page)).toContainText('Frosch aufnehmen');
    // The frog is for another press. The next round starts with the mouse again.
    await page.reload();
    await button(page, 'Fortsetzen').click();
    await expect(promptOf(page)).toContainText('Maus aufnehmen');
    await settled(page);
  }
});

test('the second half of a double click takes nothing else', async ({ page }) => {
  const { state } = betweenTwo();
  await start(page, state);
  const { x, y } = await middle(promptOf(page));
  await atOnce(page, async () => {
    await page.mouse.click(x, y);
    await expect(promptOf(page)).toContainText('Frosch aufnehmen');
    await page.mouse.click(x, y);
  });
  await settled(page);
  await carries(page, 1);
  await page.mouse.click(x, y);
  await carries(page, 2);
});

test('a double click on a mouse beside the pile takes it and opens nothing', async ({ page }) => {
  const { state, mouse } = besidePile();
  await start(page, state);
  const { x, y } = await spotOf(page, state, mouse);
  await atOnce(page, async () => {
    await page.mouse.click(x, y);
    await carries(page, 1);
    await page.mouse.click(x, y);
  });
  await settled(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // The next press there means the pile.
  await page.mouse.click(x, y);
  await expect(page.getByRole('dialog', { name: 'Frischbeutehaufen' })).toBeVisible();
});

for (const key of ['Enter', 'Space'] as const) {
  test(`one press of ${key} on the button takes one thing, however long or quick`, async ({
    page,
  }) => {
    const { state } = betweenTwo();
    await start(page, state);
    await promptOf(page).focus();
    await atOnce(page, async () => {
      await page.keyboard.press(key);
      await expect(promptOf(page)).toContainText('Frosch aufnehmen');
      await page.keyboard.press(key);
    });
    await settled(page);
    await carries(page, 1);

    await page.reload();
    await button(page, 'Fortsetzen').click();
    await settled(page);
    await promptOf(page).focus();
    await page.keyboard.down(key);
    for (let count = 0; count < 10; count += 1) {
      await page.waitForTimeout(50);
      await page.keyboard.down(key);
    }
    await page.keyboard.up(key);
    await settled(page);
    await carries(page, 1);
    // The next one counts again and takes the last thing. The keyboard stays with the game.
    await page.keyboard.press(key);
    await carries(page, 2);
    await expect(promptOf(page)).toBeHidden();
    await expect(hudOf(page)).toBeFocused();
  });
}

test('a space bar that is held means what the button said when it went down', async ({ page }) => {
  const { state } = betweenTwo();
  await start(page, state);
  await promptOf(page).focus();
  await page.keyboard.down('Space');
  await page.keyboard.press('KeyE');
  await expect(promptOf(page)).toContainText('Frosch aufnehmen');
  await page.keyboard.up('Space');
  await settled(page);
  await carries(page, 1);
});

test('the game keeps the keyboard after the button of the goal has gone', async ({ page }) => {
  await startWalk(page);
  const goal = page.locator('.goal');
  await goal.focus();
  await page.keyboard.press('Enter');
  await expect(goal).toBeHidden();
  await expect(hudOf(page)).toBeFocused();
});

test('the same answer twice is read aloud twice', async ({ page }) => {
  const state = atDen(9, 600);
  state.player.pos = { zone: 'camp', x: 24, y: 20 };
  const { pos } = lay(state, 'frog', { x: 3, y: -1 });
  await start(page, state);
  const { x, y } = await spotOf(page, state, pos);
  const answer = page.getByText('Zu weit entfernt.');
  await page.mouse.click(x, y);
  const first = await answer.elementHandle();
  await page.mouse.click(x, y);
  // Only a new node is a new message for a screen reader.
  await expect.poll(() => first.evaluate((node) => node.isConnected)).toBe(false);
  await expect(answer).toBeVisible();
});

test.describe('with touch', () => {
  test.use({ hasTouch: true });

  test('a double tap on the paw takes one thing', async ({ page }) => {
    const { state } = betweenTwo();
    await start(page, state, 'tap');
    const paw = await middle(button(page, 'Handeln'));
    await atOnce(page, async () => {
      await page.touchscreen.tap(paw.x, paw.y);
      await expect(promptOf(page)).toContainText('Frosch aufnehmen');
      await page.touchscreen.tap(paw.x, paw.y);
    });
    await settled(page);
    await carries(page, 1);
    await page.touchscreen.tap(paw.x, paw.y);
    await carries(page, 2);
  });
});
