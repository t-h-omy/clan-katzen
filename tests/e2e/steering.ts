import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { content } from '../../src/game/content/index.ts';
import type { GameState } from '../../src/game/core/state.ts';
import { DATABASE } from '../../src/game/persistence/indexed-db.ts';
import { Camera } from '../../src/game/presentation/world/camera.ts';
import { atDen } from '../fixtures/den.ts';
import { button, importSave, saveOf, settled } from './helpers.ts';

interface Spot {
  x: number;
  y: number;
}

export const hudOf = (page: Page) => page.getByRole('main', { name: 'Mondpfote', exact: true });
export const taskOf = (page: Page) => page.getByRole('region', { name: 'Aufgaben' });
/** What the banner asks for. Screen readers get the same words once more, out of sight. */
export const hintOf = (page: Page, words: string) =>
  taskOf(page).locator('.task-hint', { hasText: words });
/** What it says for a moment about something that has just been done. */
export const metOf = (page: Page, words: string) =>
  taskOf(page).locator('.task-met', { hasText: words });
/** The touch button for a jump. Its name also says what that costs or why it does not work. */
export const pawOf = (page: Page) => button(page, /^Springen/);
/** Loads this game like a player who has brought it along as a file. */
export async function start(page: Page, state: GameState, slot = 1) {
  await importSave(page, await saveOf(state), slot);
  await button(page, `Laden, Platz ${String(slot)}`).click();
  await expect(hudOf(page)).toBeFocused();
  // By then the world has been drawn, and the same spot may be pressed again.
  await runOn(page, 500);
}
/** Turns the page, but not so fast that it counts as the second half of a press. */
export async function turnTo(page: Page, talk: Locator, words: string) {
  await settled(page);
  await page.keyboard.press('KeyE');
  await expect(talk).toContainText(words);
}

/** The keys for each direction of the arrow, clockwise from north. */
const KEYS = ['W', 'WD', 'D', 'DS', 'S', 'SA', 'A', 'AW'];
/** Steers like a player who looks at nothing but the arrow. */
export function byArrow(page: Page) {
  let held = '';
  const hold = async (keys: string) => {
    for (const key of held) if (!keys.includes(key)) await page.keyboard.up(`Key${key}`);
    for (const key of keys) if (!held.includes(key)) await page.keyboard.down(`Key${key}`);
    held = keys;
  };
  return {
    /** Takes the keys for this moment. Without an arrow it stands still. */
    steer: async () => {
      const angle = await page.evaluate(() => {
        const arrow = document.querySelector('.task .arrow path');
        return /rotate\((\d+)/.exec(arrow?.getAttribute('transform') ?? '')?.[1];
      });
      await hold((angle !== undefined && KEYS[Number(angle) / 45]) || '');
    },
    stop: () => hold(''),
  };
}
export async function followArrow(page: Page, until: Locator) {
  const { steer, stop } = byArrow(page);
  await expect(async () => {
    // The arrow rests for a moment while the banner shows what has just been done.
    await steer();
    expect(await until.isVisible()).toBe(true);
  }).toPass({ timeout: 60_000, intervals: [40] });
  await stop();
}
/** Follows the arrow until this thing is in reach. Whoever has walked past it turns back. */
export async function reach(page: Page, name: RegExp) {
  const thing = button(page, name);
  await expect(async () => {
    await followArrow(page, thing);
    expect(await thing.isVisible()).toBe(true);
  }).toPass({ timeout: 90_000 });
}

/** Starts at the den. The goal lies straight in the north and shows how far away it is. */
export async function startWalk(page: Page, by: 'click' | 'tap' = 'click', state = atDen(9, 1260)) {
  state.world.discoveries.push('warriorDen');
  state.world.target = { zone: 'camp', place: 'warriorDen' };
  await importSave(page, await saveOf(state));
  await button(page, 'Laden, Platz 1')[by]();
  await expect(hudOf(page)).toBeFocused();
  // Whoever taps faster than this double taps, and the second half reaches nothing.
  await runOn(page, 500);
}
async function tilesLeft(page: Page): Promise<number> {
  const goal = await page.locator('.goal').innerText();
  const tiles = /(\d+)\sFelder/.exec(goal)?.[1];
  if (!tiles) throw new Error(`no distance in ${goal}`);
  return Number(tiles);
}
/** What sets it in motion can come along, or a slow machine might look only at the end of the way. */
export async function walks(page: Page, to: 'north' | 'south', start?: () => Promise<void>) {
  const before = await tilesLeft(page);
  await start?.();
  const now = expect.poll(() => tilesLeft(page), { intervals: [50] });
  if (to === 'north') await now.toBeLessThan(before);
  else await now.toBeGreaterThan(before);
}
/** Lets the game run. A slow machine needs longer until enough pictures were drawn. */
const runOn = (page: Page, ms: number) =>
  page.evaluate(
    (length) =>
      new Promise<void>((done) => {
        const end = performance.now() + length;
        let pictures = 0;
        const count = () => {
          pictures += 1;
          if (pictures > length / 70 && performance.now() > end) done();
          else requestAnimationFrame(count);
        };
        count();
      }),
    ms,
  );
/** Prove first that the same way is free, or a wall could stop the cat instead. */
export async function stands(page: Page) {
  await runOn(page, 150);
  const before = await tilesLeft(page);
  await runOn(page, 700);
  expect(await tilesLeft(page)).toBe(before);
}

export async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`${String(locator)} is not on the screen`);
  return box;
}
export async function middle(locator: Locator): Promise<Spot> {
  const { x, y, width, height } = await boxOf(locator);
  return { x: x + width / 2, y: y + height / 2 };
}
/** Where a place, or a spot so many tiles above it, is on the screen while the cat stands. */
export function spotOf(page: Page, { player }: GameState, at: string | Spot, above = 0): Spot {
  const screen = page.viewportSize();
  const place = typeof at === 'string' ? content.pois.find((poi) => poi.id === at) : at;
  const map = content.zones.find((zone) => zone.id === player.pos.zone);
  if (!screen || !place || !map) throw new Error(`${JSON.stringify(at)} is not on the screen`);
  const still = { heading: undefined, nowMs: 0, motion: false, zoom: 1 };
  const view = new Camera().update({ zone: map.id, map, screen, player: player.pos, ...still });
  return {
    x: screen.width / 2 + (place.x - view.x) * view.tile,
    y: screen.height / 2 + (place.y - above - view.y) * view.tile,
  };
}
/** A spot within the box where such a part lies now. */
export const spotOn = (page: Page, box: Awaited<ReturnType<typeof boxOf>>, part: string) =>
  page.evaluate(
    ([{ x, y, width, height }, selector]) => {
      for (let down = 0.1; down < 1; down += 0.1) {
        for (let along = 0.1; along < 1; along += 0.1) {
          const spot = { x: x + width * along, y: y + height * down };
          if (document.elementFromPoint(spot.x, spot.y)?.closest(selector)) return spot;
        }
      }
      throw new Error(`no ${selector} lies here, choose another screen size`);
    },
    [box, part] as const,
  );

/**
 * Several real fingers. Playwright itself taps with one, and only Chromium offers more. All
 * of them lift together, the one with the lowest number first.
 */
export async function fingersOn(page: Page) {
  const devtools = await page.context().newCDPSession(page);
  const down = new Map<number, Spot>();
  const send = async (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel') => {
    const touchPoints = [...down].map(([id, spot]) => ({ id, ...spot }));
    await devtools.send('Input.dispatchTouchEvent', { type, touchPoints });
  };
  return {
    press: (finger: number, at: Spot) => {
      down.set(finger, at);
      return send('touchStart');
    },
    move: (finger: number, to: Spot) => {
      down.set(finger, to);
      return send('touchMove');
    },
    lift: () => {
      down.clear();
      return send('touchEnd');
    },
    /** The system takes them away, for a gesture of its own. */
    cancel: () => {
      down.clear();
      return send('touchCancel');
    },
  };
}

/**
 * For the page these presses all happen in the same moment, even on a slow machine.
 * Playwright's own clock forces 60 frames a second, which pile up where drawing is slow.
 */
export async function atOnce(page: Page, press: () => Promise<void>) {
  const real = await page.evaluateHandle(() => {
    const now = performance.now();
    const timeStamp = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp');
    Object.defineProperty(Event.prototype, 'timeStamp', { configurable: true, get: () => now });
    return { timeStamp };
  });
  await press();
  await real.evaluate((properties) => {
    Object.defineProperties(Event.prototype, properties as PropertyDescriptorMap);
  });
}
/** Call it before the page loads. The result lets time jump, as a hidden page sees it. */
export async function timeJumps(page: Page) {
  await page.addInitScript(() => {
    let skipped = 0;
    window.addEventListener('test-skip', (event) => {
      skipped += (event as CustomEvent<number>).detail;
    });
    const now = performance.now.bind(performance);
    performance.now = () => now() + skipped;
    const nextFrame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (draw) =>
      nextFrame((time) => {
        draw(time + skipped);
      });
    const real = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp');
    Object.defineProperty(Event.prototype, 'timeStamp', {
      configurable: true,
      get() {
        return Number(real?.get?.call(this)) + skipped;
      },
    });
  });
  return (ms: number) =>
    page.evaluate((detail) => {
      window.dispatchEvent(new CustomEvent('test-skip', { detail }));
    }, ms);
}
/** What a covered tab reports. Playwright keeps every page visible. */
export const cover = (page: Page) =>
  page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('blur'));
  });
export const uncover = (page: Page) =>
  page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('focus'));
  });

const readSlot = (page: Page) =>
  page.evaluate(async (name) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name);
      request.onsuccess = () => {
        resolve(request.result);
      };
      request.onerror = () => {
        reject(new Error('open failed'));
      };
    });
    const { revision, current } = await new Promise<{ revision: number; current: Uint8Array }>(
      (resolve) => {
        const request = db.transaction('slots').objectStore('slots').get('1');
        request.onsuccess = () => {
          resolve(request.result as { revision: number; current: Uint8Array });
        };
      },
    );
    db.close();
    return { revision, text: new TextDecoder().decode(current) };
  }, DATABASE);
/** The game as it lies on the disk. */
export const savedGame = async (page: Page): Promise<GameState> =>
  (JSON.parse((await readSlot(page)).text) as { payload: GameState }).payload;
/** Saves in the open pause menu and returns the whole state. */
export async function saveNow(page: Page): Promise<GameState> {
  const { revision } = await readSlot(page);
  const pause = page.getByRole('dialog', { name: 'Pause' });
  await expect(pause).toBeVisible();
  await settled(page);
  await pause.getByRole('button', { name: 'Speichern' }).press('Enter');
  await expect.poll(async () => (await readSlot(page)).revision).toBe(revision + 1);
  return savedGame(page);
}
