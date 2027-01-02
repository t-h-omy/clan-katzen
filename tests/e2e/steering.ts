import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { content } from '../../src/game/content/index.ts';
import type { GameState } from '../../src/game/core/state.ts';
import { DATABASE } from '../../src/game/persistence/indexed-db.ts';
import { Camera } from '../../src/game/presentation/world/camera.ts';
import { coversOf, LASTING } from '../../src/ui/game/covers.ts';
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
  await pictured(page);
}
/** Turns the page, but not so fast that it counts as the second half of a press. */
export async function turnTo(page: Page, talk: Locator, words: string) {
  await settled(page);
  await page.keyboard.press('KeyE');
  await expect(talk).toContainText(words);
}

/** Goes this way from now on, in eighths of a turn from north, clockwise, or stands still. */
export type Head = (way?: number) => Promise<void>;
/** The keys for each of these ways. */
const KEYS = ['W', 'WD', 'D', 'DS', 'S', 'SA', 'A', 'AW'];
export function keysOn(page: Page): Head {
  let held = '';
  return async (way) => {
    const keys = way === undefined ? '' : (KEYS[way] ?? '');
    for (const key of held) if (!keys.includes(key)) await page.keyboard.up(`Key${key}`);
    for (const key of keys) if (!held.includes(key)) await page.keyboard.down(`Key${key}`);
    held = keys;
  };
}
/** After so long without getting any nearer there must be something in the way. */
const STUCK_MS = 1500;
/** Steers like a player who follows the arrow and goes around what stands in the way. */
export function byArrow(page: Page, head = keysOn(page)) {
  let seen = '';
  let since = 0;
  let tries = 0;
  return {
    /** Takes the way for this moment. Without an arrow it stands still. */
    steer: async () => {
      const { angle, words } = await page.evaluate(() => {
        const task = document.querySelector('.task');
        const arrow = task?.querySelector('.arrow path')?.getAttribute('transform') ?? '';
        return { angle: /rotate\((\d+)/.exec(arrow)?.[1], words: task?.textContent ?? '' };
      });
      const way = angle === undefined ? undefined : Number(angle) / 45;
      if (way === undefined || words !== seen) {
        [seen, since] = [words, Date.now()];
        if (way === undefined) tries = 0;
      } else if (Date.now() - since > STUCK_MS) {
        // The arrow points straight to the goal. First to one side, then farther to the other.
        tries += 1;
        await head((way + (tries % 2 ? 2 : 6)) % 8);
        await page.waitForTimeout(400 * tries);
        since = Date.now();
      }
      await head(way);
    },
    stop: () => head(),
  };
}
export async function followArrow(page: Page, until: Locator, head?: Head) {
  const { steer, stop } = byArrow(page, head);
  await expect(async () => {
    // The arrow rests for a moment while the banner shows what has just been done.
    await steer();
    expect(await until.isVisible()).toBe(true);
  }).toPass({ timeout: 60_000, intervals: [40] });
  await stop();
}
/** Follows the arrow until this thing is in reach. Whoever has walked past it turns back. */
export async function reach(page: Page, name: RegExp, head?: Head) {
  const thing = button(page, name);
  await expect(async () => {
    await followArrow(page, thing, head);
    expect(await thing.isVisible()).toBe(true);
  }).toPass({ timeout: 90_000 });
}

/**
 * The first minute of a new cat: it runs into the ball of moss, sneaks up to it and jumps at it,
 * up to where its leader waits.
 */
export async function playBall(
  page: Page,
  act: (deed: 'sneak' | 'jump') => Promise<void>,
  head?: Head,
) {
  const task = taskOf(page);
  const { steer, stop } = byArrow(page, head);
  const upTo = async (words: string) => {
    await expect(async () => {
      await steer();
      expect(await task.textContent()).toContain(words);
    }).toPass({ timeout: 60_000, intervals: [40] });
    await stop();
  };
  await expect(task).toContainText('lauf', { ignoreCase: true });
  await upTo('und schleich dich an!');
  await act('sneak');
  await upTo(' den Moosball!');
  const isInReach = button(page, /Moosball anspringen/).or(page.locator('.cluster .act.lit'));
  await expect(async () => {
    await steer();
    if (await isInReach.isVisible()) {
      await stop();
      await act('jump');
      await page.waitForTimeout(700);
    }
    expect(await task.textContent()).toContain('sprich mit Eschenstern.');
  }).toPass({ timeout: 60_000, intervals: [40] });
  await stop();
}

/** Starts at the den. The goal lies straight in the north and shows how far away it is. */
export async function startWalk(page: Page, by: 'click' | 'tap' = 'click', state = atDen(9, 1260)) {
  state.world.discoveries.push('warriorDen');
  state.world.target = { zone: 'camp', place: 'warriorDen' };
  await importSave(page, await saveOf(state));
  await button(page, 'Laden, Platz 1')[by]();
  await expect(hudOf(page)).toBeFocused();
  await pictured(page);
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
export const runOn = (page: Page, ms: number) =>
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
/**
 * Where nothing is drawn yet, a press on the world reaches nothing. On a busy machine the picture
 * may come seconds after the display. By then the same spot may be pressed again as well.
 */
export async function pictured(page: Page) {
  await page.locator('.stage canvas[aria-hidden]').waitFor({ state: 'attached' });
  await runOn(page, 500);
}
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
export async function spotOf(
  page: Page,
  { player }: GameState,
  at: string | Spot,
  above = 0,
): Promise<Spot> {
  const screen = page.viewportSize();
  const place = typeof at === 'string' ? content.pois.find((poi) => poi.id === at) : at;
  const map = content.zones.find((zone) => zone.id === player.pos.zone);
  if (!screen || !place || !map) throw new Error(`${JSON.stringify(at)} is not on the screen`);
  const covers = await page.locator('.hud').evaluate(coversOf, LASTING);
  const still = { heading: undefined, nowMs: 0, motion: false, zoom: 1, covers };
  const view = new Camera().update({ zone: map.id, map, screen, player: player.pos, ...still });
  return {
    x: screen.width / 2 + (place.x - view.x) * view.tile,
    y: screen.height / 2 + (place.y - above - view.y) * view.tile,
  };
}
/** Whether the words of a talk leave this cat and the other one in sight, from ears to paws. */
export async function bothSeen(page: Page, { player, npcs }: GameState, id: string, talk: Locator) {
  const [screen, other] = [page.viewportSize(), npcs[id]?.pos];
  const map = content.zones.find((zone) => zone.id === player.pos.zone);
  if (!screen || !map || !other) throw new Error(`nobody speaks with ${id}`);
  const { y: free } = await boxOf(talk);
  const focus = { cats: [player.pos, other], room: free / screen.height };
  const still = { heading: undefined, nowMs: 0, motion: false, zoom: 1, focus };
  const view = new Camera().update({ zone: map.id, map, screen, player: player.pos, ...still });
  return focus.cats.every(({ y }) => {
    const [ears, paws] = [y - 1.1, y].map((at) => screen.height / 2 + (at - view.y) * view.tile);
    return ears !== undefined && paws !== undefined && ears >= 0 && paws <= free;
  });
}
const SHOWN = `${LASTING}, .banner, .prompt, .scents, .stick, .cluster button`;
/** Which parts of the display lie over the own cat now, from its ears to its paws. */
export async function onOwnCat(page: Page, state: GameState, parts = SHOWN) {
  const { pos } = state.player;
  const [ears, paws] = [await spotOf(page, state, pos, 1.1), await spotOf(page, state, pos)];
  return page.evaluate(
    ([{ x, y }, lowest, selector]) =>
      [...document.querySelectorAll(selector)]
        .filter((part) => {
          const { left, right, top, bottom } = part.getBoundingClientRect();
          return left < x + 8 && right > x - 8 && top < lowest && bottom > y;
        })
        .map(({ className }) => className),
    [ears, paws.y, parts] as const,
  );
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

/** A thumb that holds the stick, until it stands still. Only in Chromium. */
export async function thumbOn(page: Page): Promise<Head> {
  const fingers = await fingersOn(page);
  const stick = page.locator('.stick');
  let held: number | undefined;
  return async (way) => {
    if (way === held) return;
    if (way === undefined) await fingers.lift();
    else {
      const { x, y } = await middle(stick);
      if (held === undefined) await fingers.press(1, { x, y });
      const angle = (way * Math.PI) / 4;
      await fingers.move(1, { x: x + 50 * Math.sin(angle), y: y - 50 * Math.cos(angle) });
    }
    held = way;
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
export async function saveNow(
  page: Page,
  press = (save: Locator) => save.press('Enter'),
): Promise<GameState> {
  const { revision } = await readSlot(page);
  const pause = page.getByRole('dialog', { name: 'Pause' });
  await expect(pause).toBeVisible();
  await settled(page);
  await press(pause.getByRole('button', { name: 'Speichern' }));
  await expect.poll(async () => (await readSlot(page)).revision).toBe(revision + 1);
  return savedGame(page);
}
