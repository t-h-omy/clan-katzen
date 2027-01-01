import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { content } from '../../src/game/content/index.ts';
import type { ZoneId } from '../../src/game/core/state.ts';
import { atDen } from '../fixtures/den.ts';
import { finishTraining } from '../fixtures/game.ts';
import { button, importSave, saveOf, setScale, settled } from './helpers.ts';
import { atOnce, boxOf, hudOf, middle, pictured, spotOf, stands, startWalk } from './steering.ts';
import { test } from './test.ts';

/** Seven tiles from the den where the cat stands, and still on the screen. */
const FAR = 'elderDen';
const UNKNOWN = 'Unbekannter Ort. Geh näher heran.';
const goalOf = (page: Page) => page.locator('.goal');

/** Starts with a mark on the den of the warriors. */
async function startMarked(page: Page, by: 'click' | 'tap', ...known: string[]) {
  const state = atDen(9, 1260);
  state.world.discoveries.push(...known);
  for (const { id, zone } of content.pois) {
    if (known.includes(id)) state.world.zones[zone].visited = true;
  }
  await startWalk(page, by, state);
  await expect(goalOf(page)).toContainText('Kriegerbau');
  return { far: await spotOf(page, state, FAR), state };
}
/** Whether the browser would open its own menu. */
const watchMenu = (page: Page) =>
  page.evaluate(() => {
    window.addEventListener('contextmenu', (event) => {
      document.title = event.defaultPrevented ? 'no menu' : 'menu';
    });
  });

test('a click on a farther place marks it, and the cat stays where it is', async ({ page }) => {
  const { far } = await startMarked(page, 'click', FAR);
  await watchMenu(page);
  await page.mouse.click(far.x, far.y, { button: 'right' });
  await expect(page).toHaveTitle('no menu');
  await settled(page);
  await expect(goalOf(page)).toContainText('Kriegerbau');

  await page.mouse.click(far.x, far.y);
  await expect(goalOf(page)).toContainText('Ältestenbau');
  await stands(page);
  // Neither half of a double click takes the mark back.
  await atOnce(page, async () => {
    await page.mouse.click(far.x, far.y);
    await page.mouse.click(far.x, far.y);
  });
  await settled(page);
  await expect(goalOf(page)).toContainText('Ältestenbau');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.keyboard.press('Escape');
  await settled(page);
  await button(page, 'Speichern').click();
  const pause = page.getByRole('dialog', { name: 'Pause' });
  await expect(pause.getByRole('status')).toHaveText('Gespeichert');
  await page.reload();
  await button(page, 'Fortsetzen').click();
  await expect(goalOf(page)).toContainText('Ältestenbau');
});

test('a double click keeps the mark although its button comes up right there', async ({ page }) => {
  const den = content.pois.find(({ id }) => id === 'warriorDen');
  if (!den) throw new Error('no such den');
  const state = atDen(9, 1260);
  // From here the den lies where the button of the goal will be.
  state.player.pos = { zone: 'camp', x: den.x, y: den.y + 5.4 };
  state.world.discoveries.push(den.id);
  await importSave(page, await saveOf(state));
  await button(page, 'Laden, Platz 1').click();
  await expect(hudOf(page)).toBeFocused();
  await pictured(page);
  const { x, y } = await spotOf(page, state, den.id);
  const goal = goalOf(page);
  await atOnce(page, async () => {
    await page.mouse.click(x, y);
    await expect(goal).toContainText('Kriegerbau');
    const { x: left, y: top, width, height } = await boxOf(goal);
    const isBelow = x > left && x < left + width && y > top && y < top + height;
    expect(isBelow, 'choose another distance').toBe(true);
    await page.mouse.click(x, y);
  });
  await settled(page);
  await expect(goal).toContainText('Kriegerbau');

  // A press that only just misses the button takes nothing from the next one.
  const box = await boxOf(goal);
  await atOnce(page, async () => {
    await page.mouse.click(x, box.y + box.height + 6);
    await page.mouse.click(x, box.y + box.height - 6);
  });
  await expect(goal).toBeHidden();
});

test('a click on an unknown place says so each time and keeps the mark', async ({ page }) => {
  const { far, state } = await startMarked(page, 'click', 'pile');
  const answer = page.getByText(UNKNOWN);
  for (let count = 0; count < 2; count += 1) {
    await page.mouse.click(far.x, far.y);
    await expect(answer).toBeVisible();
    await expect(goalOf(page)).toContainText('Kriegerbau');
    await expect(answer).toBeHidden();
  }
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // The answer to the next click takes its place at once.
  await page.mouse.click(far.x, far.y);
  await expect(answer).toBeVisible();
  const pile = await spotOf(page, state, 'pile');
  await page.mouse.click(pile.x, pile.y);
  await expect(goalOf(page)).toContainText('Frischbeutehaufen');
  expect(await answer.isVisible()).toBe(false);

  // Whoever follows the advice learns the name, and the advice does not come back.
  await page.mouse.click(far.x, far.y);
  await expect(answer).toBeVisible();
  await page.keyboard.down('KeyA');
  const found = page.getByText('Entdeckt: Ältestenbau');
  await expect(found).toBeVisible();
  await page.keyboard.up('KeyA');
  await expect(found).toBeHidden();
  expect(await answer.isVisible()).toBe(false);
});

test('the answer to a click waits until a discovery has been told', async ({ page }) => {
  const state = atDen(9, 1260);
  await importSave(page, await saveOf(state));
  await button(page, 'Laden, Platz 1').click();
  const found = page.getByText('Entdeckt: Schülerbau');
  await expect(found).toBeVisible();
  const far = await spotOf(page, state, FAR);
  await page.mouse.click(far.x, far.y);
  await page.waitForTimeout(100);
  expect(await found.isVisible()).toBe(true);
  await expect(page.getByText(UNKNOWN)).toBeVisible();
  expect(await found.isVisible()).toBe(false);
});

test.describe('with touch', () => {
  test.use({ hasTouch: true });

  test('a tap marks a farther place as well', async ({ page }) => {
    const { far } = await startMarked(page, 'tap', FAR);
    await page.touchscreen.tap(far.x, far.y);
    await expect(goalOf(page)).toContainText('Ältestenbau');
    await stands(page);
    await button(page, 'Karte').tap();
    // Nobody right-clicks with a finger.
    await expect(page.getByRole('dialog', { name: 'Karte' })).toBeVisible();
    await expect(page.getByText('Rechtsklick')).toBeHidden();
  });
});

/** Where a place lies on the open map, or the middle of the zone. Scrolls there first. */
async function onMap(page: Page, zone: ZoneId, id?: string) {
  const index = content.zones.findIndex((entry) => entry.id === zone);
  const shape = page.locator('.map-zone').nth(index).locator('.seen, .unseen');
  await shape.scrollIntoViewIfNeeded();
  const { width, height } = content.zones[index] ?? { width: 1, height: 1 };
  const place = content.pois.find((poi) => poi.id === id) ?? { x: width / 2, y: height / 2 };
  const box = await boxOf(shape);
  return {
    x: box.x + (place.x / width) * box.width,
    y: box.y + (place.y / height) * box.height,
  };
}
/** A right click on the map and the answer below it. */
async function mark(page: Page, spot: { x: number; y: number }, answer: string) {
  await page.mouse.click(spot.x, spot.y, { button: 'right' });
  const map = page.getByRole('dialog', { name: 'Karte' });
  await expect(map.getByRole('status')).toHaveText(answer);
}

test('a right click on the map marks a discovered place or a zone', async ({ page }) => {
  // Larger text also enlarges the map.
  await page.goto('./');
  await setScale(page, 125);
  await startMarked(page, 'click', 'oldOak');
  await watchMenu(page);
  await page.keyboard.press('KeyM');
  const map = page.getByRole('dialog', { name: 'Karte' });
  const hint = map.getByText('Mit einem Rechtsklick');
  await expect(hint).toBeVisible();
  await settled(page);
  // The list offers no way to the place where the cat already is.
  await expect(map.getByText('Du bist hier')).toHaveCount(2);
  await expect(map.getByRole('button', { name: /Schülerbau/ })).toHaveCount(0);
  const list = map.getByRole('heading', { name: 'Ziele' });
  const { y: before } = await boxOf(list);
  const isOnOak = async () => {
    await expect(button(page, 'Route beenden: Alte Eiche')).toBeVisible();
    const oak = await onMap(page, 'oak', 'oldOak');
    const pin = await middle(map.locator('.map-pin'));
    expect(Math.hypot(pin.x - oak.x, pin.y - oak.y)).toBeLessThan(2);
  };
  // A little beside the place still means the place.
  const { x, y } = await onMap(page, 'oak', 'oldOak');
  await mark(page, { x: x + 9, y: y - 9 }, 'Route nach Alte Eiche gesetzt.');
  await expect(page).toHaveTitle('no menu');
  await isOnOak();
  await expect(hint).toBeHidden();
  // The answer takes the room of the hint, so nothing below it moves.
  expect((await boxOf(list)).y).toBe(before);
  // Once more keeps it, and the left button only looks.
  await mark(page, await onMap(page, 'oak', 'oldOak'), 'Route nach Alte Eiche gesetzt.');
  await isOnOak();
  const wind = await onMap(page, 'wind');
  await page.mouse.click(wind.x, wind.y);
  await isOnOak();

  await mark(page, await onMap(page, 'wind'), 'Route nach WindClan-Grenze gesetzt.');
  const isStillWind = () => expect(button(page, 'Route beenden: WindClan-Grenze')).toBeVisible();
  await isStillWind();
  await mark(page, await onMap(page, 'camp'), 'Hier kennst du keinen Ort.');
  await isStillWind();
  await mark(page, await onMap(page, 'camp', 'apprenticeDen'), 'Du bist schon dort.');
  await isStillWind();
  await mark(page, await onMap(page, 'shadow'), 'Dieses Gebiet kennst du noch nicht.');
  await isStillWind();
  // One of three rows above the border of the RiverClan there is no zone.
  const river = await onMap(page, 'river');
  const row = (await boxOf(map.locator('.map-picture'))).height / 3;
  await mark(page, { x: river.x, y: river.y - row }, 'Hier kennst du keinen Ort.');
  await isStillWind();
  // The menu key acts on what has the focus, which is no spot on the map.
  await map.getByRole('group').press('Shift+F10');
  await settled(page);
  await expect(map.getByRole('status')).toHaveText('Hier kennst du keinen Ort.');

  await page.keyboard.press('Escape');
  await expect(goalOf(page)).toContainText('WindClan-Grenze');
});

test('on the first day only the open zones can be marked', async ({ page }) => {
  const state = atDen(1, 540);
  finishTraining(state, 'T02');
  await startWalk(page, 'click', state);
  await page.keyboard.press('KeyM');
  await expect(page.getByRole('dialog', { name: 'Karte' })).toBeVisible();
  await settled(page);
  await mark(page, await onMap(page, 'oak'), 'Eichenwald ist noch gesperrt.');
  await expect(button(page, 'Route beenden: Kriegerbau')).toBeVisible();
  await mark(page, await onMap(page, 'sand'), 'Route nach Sandkuhle gesetzt.');
});

test('a right press that began in the world marks nothing on the map', async ({ page }) => {
  await startMarked(page, 'click', 'oldOak');
  await page.keyboard.press('KeyM');
  const map = page.getByRole('dialog', { name: 'Karte' });
  await expect(map).toBeVisible();
  const spot = await middle(map.getByRole('group'));
  await page.keyboard.press('KeyM');
  await expect(map).toBeHidden();
  await page.mouse.move(spot.x, spot.y);
  await page.mouse.down({ button: 'right' });
  await page.keyboard.press('KeyM');
  await expect(map).toBeVisible();
  await settled(page);
  await page.mouse.up({ button: 'right' });
  // Windows asks for the menu now. Other systems did so on the press, so ask once more here.
  await map.locator('.map-picture').evaluate((picture, { x: clientX, y: clientY }) => {
    const ask = { bubbles: true, cancelable: true, button: 2, clientX, clientY };
    picture.dispatchEvent(new PointerEvent('contextmenu', ask));
  }, spot);
  await settled(page);
  // No answer has taken the place of the hint.
  await expect(map.getByText('Mit einem Rechtsklick')).toBeVisible();
  await expect(button(page, 'Route beenden: Kriegerbau')).toBeVisible();

  await mark(page, await onMap(page, 'oak', 'oldOak'), 'Route nach Alte Eiche gesetzt.');
});
