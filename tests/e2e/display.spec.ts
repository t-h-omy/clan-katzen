import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { content } from '../../src/game/content/index.ts';
import { Camera } from '../../src/game/presentation/world/camera.ts';
import { compileGrid, isSolid } from '../../src/game/world/grid.ts';
import { coversOf, LASTING } from '../../src/ui/game/covers.ts';
import { ZOOMS } from '../../src/ui/ports.ts';
import { lessonStep } from '../fixtures/hunt.ts';
import { homeAt, lessonAt } from '../fixtures/lesson.ts';
import { loaded } from '../fixtures/loaded.ts';
import {
  button,
  dialog,
  importSave,
  misfits,
  overlaps,
  saveOf,
  SCALES,
  settled,
  unreachable,
} from './helpers.ts';
import { start, taskOf } from './steering.ts';
import { test } from './test.ts';

// A record of so many screens would take several times as long as the tests themselves. What
// fails names the screen.
test.use({ trace: 'off' });

const SCREENS = [
  [360, 640],
  [390, 844],
  [412, 915],
  [600, 960],
  [768, 1024],
  [640, 360],
  [740, 360],
  [844, 390],
  [915, 412],
  [800, 600],
  [1024, 768],
  [1280, 720],
  [1920, 1080],
] as const;
/** Upright, and lower still. */
const SHORT_SCREENS = [
  [320, 568],
  [360, 560],
  [375, 553],
] as const;
/** Lower still: phones with the bar of the browser, and windows just high enough for the rest. */
const LOW_SCREENS = [
  [640, 276],
  [740, 290],
  [780, 280],
  [640, 320],
  [740, 304],
  [844, 308],
  [915, 312],
  [800, 481],
  [1024, 500],
  [1280, 481],
  [1920, 481],
] as const;

/** Two apps side by side, large letters of the system, and the outside of a folding phone. */
const TINY_SCREENS = [
  [412, 381],
  [360, 324],
  [452, 320],
  [395, 280],
  [320, 480],
  [277, 615],
  [569, 223],
  [700, 223],
] as const;

/** Every tile of the first day to which a cat can walk from here. */
function reachable(id: string, from: readonly [number, number]) {
  const map = content.zones.find((zone) => zone.id === id);
  if (!map) throw new Error(`no zone ${id}`);
  const grid = compileGrid(map);
  const seen = new Set<number>();
  const ahead = [from];
  for (let at = ahead.pop(); at; at = ahead.pop()) {
    const [x, y] = at;
    const isBeside = x < 0 || y < 0 || x >= map.width || y >= map.height;
    if (isBeside || seen.has(y * map.width + x) || isSolid(grid, x, y)) continue;
    seen.add(y * map.width + x);
    ahead.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  const spots = [...seen].map((tile) => ({
    x: (tile % map.width) + 0.5,
    y: Math.floor(tile / map.width) + 0.5,
  }));
  return { map, spots };
}
const PLACES = [reachable('camp', [24, 24]), reachable('sand', [42, 28])];

/** Where more than a tenth of the cat lies under something that stays, or beside the screen. */
async function hiddenSpots(page: Page, width: number, height: number, zoom: number) {
  const hud = page.locator('.hud');
  const covers = await hud.evaluate(coversOf, LASTING);
  const boxes = await hud.evaluate(
    (root, parts) =>
      [...root.querySelectorAll(parts)]
        .map((part) => part.getBoundingClientRect())
        .map(({ left, right, top, bottom }) => ({ left, right, top, bottom })),
    LASTING.replace('.cluster', '.cluster button'),
  );
  expect(boxes.length).toBeGreaterThan(4);
  const hidden: string[] = [];
  for (const { map, spots } of PLACES) {
    for (const player of spots) {
      const still = { heading: undefined, nowMs: 0, motion: false, zoom, covers };
      const screen = { width, height };
      const { x, y, tile } = new Camera().update({ zone: map.id, map, screen, player, ...still });
      const [middle, paws] = [
        width / 2 + (player.x - x) * tile,
        height / 2 + (player.y - y) * tile,
      ];
      const [half, tall] = [tile / 3, 1.1 * tile];
      const isBeside = middle < half || middle > width - half || paws < tall || paws > height;
      let share = 0;
      for (const { left, right, top, bottom } of boxes) {
        const across = Math.min(right, middle + half) - Math.max(left, middle - half);
        const down = Math.min(bottom, paws) - Math.max(top, paws - tall);
        if (across > 0 && down > 0) share += (across * down) / (2 * half * tall);
      }
      if (isBeside || share > 0.1) hidden.push(`${map.id} ${String(player.x)} ${String(player.y)}`);
    }
  }
  return hidden;
}

/** Whatever has a color of its own and is not known to stay. The camera would not give way to it. */
const unknownParts = (page: Page) =>
  page.locator('.hud').evaluate(
    (root, known) =>
      [...root.querySelectorAll('*')]
        .filter((part) => {
          const { width, height } = part.getBoundingClientRect();
          const isPainted = !getComputedStyle(part).backgroundColor.endsWith(', 0)');
          const isSeen = part.checkVisibility({ visibilityProperty: true, opacityProperty: true });
          return isPainted && isSeen && width > 1 && height > 1 && !part.closest(known);
        })
        .map((part) => part.getAttribute('class') ?? part.tagName),
    LASTING,
  );

const setLetters = (page: Page, scale: number) =>
  page.evaluate(async (value) => {
    document.documentElement.style.setProperty('--scale', String(value / 100));
    await new Promise((done) => requestAnimationFrame(done));
  }, scale);

test('the task looks the same above every button and always says how far it is', async ({
  page,
}) => {
  await start(page, lessonAt('home'));
  const task = taskOf(page);
  await expect(task).toContainText('Felder');
  /** What can be seen of the task with each size of the letters while buttons need this room. */
  const looks = () =>
    task.evaluate(
      (banner, { scales, rooms }) => {
        const prompts = document.querySelector<HTMLElement>('.prompts');
        if (!prompts) throw new Error('no room for buttons');
        const look = (room: string) => {
          prompts.style.minHeight = room;
          const parts = [...banner.querySelectorAll('.task-open > :not(.spoken)')];
          const shown = parts
            .filter((part) => part.checkVisibility())
            .map(({ className }) => className);
          const far = banner.querySelector('.task-lead > :last-child');
          const [box, frame] = [far?.getBoundingClientRect(), banner.getBoundingClientRect()];
          // Words within a line have no width of their own, and nothing cuts them.
          const isCut =
            far !== null && far.clientWidth > 0 && far.scrollWidth > far.clientWidth + 1;
          const isWhole =
            box !== undefined &&
            !isCut &&
            box.width > 0 &&
            box.right <= frame.right + 1 &&
            box.bottom <= frame.bottom + 1;
          return { shown, isWhole };
        };
        return scales.map((scale) => {
          document.documentElement.style.setProperty('--scale', String(scale / 100));
          return rooms.map(look);
        });
      },
      { scales: [...SCALES], rooms: ['0', '3.5rem', '7rem'] },
    );
  for (const [width, height] of SCREENS) {
    await page.setViewportSize({ width, height });
    for (const [index, [alone, ...crowded]] of (await looks()).entries()) {
      const where = `${String(width)}×${String(height)} at ${String(SCALES[index])} %`;
      expect(alone?.shown, where).toEqual(expect.arrayContaining(['task-hint', 'task-aim']));
      expect(alone?.isWhole, where).toBe(true);
      expect(crowded, where).toEqual([alone, alone]);
    }
  }
});

test.describe('in the smallest windows', () => {
  test.use({ hasTouch: true });
  const full = () => {
    const state = loaded('pile', 5, 700);
    state.world.target = { zone: 'sand' };
    return state;
  };
  for (const [what, state] of [
    ['a lesson with a talk', lessonAt('report')],
    ['a wanted scent', lessonStep('T02', 'scent')],
    ['the jump after the ball', lessonAt('pounce')],
    ['an own mark and a full bag', full()],
  ] as const) {
    test(`everything stays on the screen and beside each other, with ${what}`, async ({ page }) => {
      await start(page, state);
      await page.touchscreen.tap(200, 12);
      await expect(page.locator('.stick')).toBeVisible();
      // The names of places and other messages come and go.
      await expect(page.locator('.banner:not(:empty)')).toHaveCount(0);
      for (const [width, height] of TINY_SCREENS) {
        await page.setViewportSize({ width, height });
        for (const scale of SCALES) {
          await setLetters(page, scale);
          const where = `${String(width)}×${String(height)} at ${String(scale)} %`;
          expect(await overlaps(page), where).toEqual([]);
          expect(await unreachable(page), where).toEqual([]);
          // All of it is smaller there, but never so small that no finger could hit it.
          expect(await misfits(page, 33), where).toEqual([]);
        }
      }
    });
  }
});

test('on a small screen the task comes back after the note that the clock waits', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await importSave(page, await saveOf(homeAt(20 * 60)));
  await button(page, 'Laden, Platz 1').click();
  const task = taskOf(page);
  const note = task.locator('.task-held');
  const hint = task.locator('.task-hint');
  const clock = page.getByText('Die Uhr steht still.');
  await expect(note).toHaveText('Deine Ausbildung wartet auf dich.');
  await expect(note).toBeVisible();
  await expect(hint).toBeHidden();
  await expect(clock).toBeAttached();
  await expect(hint).toBeVisible({ timeout: 10_000 });
  await expect(note).toBeHidden();
  await expect(page.locator('.clock-held')).toBeVisible();
  await expect(clock).toBeAttached();
  // With more room both stand there.
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(note).toBeVisible();
  await expect(hint).toBeVisible();
});

test.describe('wherever the cat walks', () => {
  test.use({ hasTouch: true });

  /** With an own mark one more line stands there. */
  const marked = () => {
    const state = lessonAt('home');
    state.world.discoveries.push('elderDen');
    state.world.target = { zone: 'camp', place: 'elderDen' };
    return state;
  };
  for (const [hands, mark] of [
    ['keys', false],
    ['keys', true],
    ['thumbs', false],
    ['thumbs', true],
  ] as const) {
    const name = `with ${hands}${mark ? ' and an own mark' : ''}`;
    test(`nothing that stays lies over it on any screen, ${name}`, async ({ page }) => {
      // Hundreds of screens, and a machine of the CI may be half as fast.
      test.setTimeout(480_000);
      await start(page, mark ? marked() : lessonAt('home'));
      await expect(page.locator('.goal')).toBeVisible({ visible: mark });
      const check = async (width: number, height: number, what = '') => {
        for (const scale of SCALES) {
          await setLetters(page, scale);
          for (const zoom of ZOOMS) {
            const look = `${String(scale)} %, zoom ${String(zoom)}`;
            const where = `${String(width)}×${String(height)} at ${look}${what}`;
            expect(await hiddenSpots(page, width, height, zoom), where).toEqual([]);
          }
        }
      };
      if (hands === 'thumbs') {
        const upright = SCREENS.filter(([across, down]) => down > across);
        for (const [width, height] of [...SHORT_SCREENS, ...upright]) {
          await page.setViewportSize({ width, height });
          await page.touchscreen.tap(width / 4, 12);
          await expect(button(page, 'Trotzdem spielen')).toBeVisible();
          await expect.poll(() => unknownParts(page)).toEqual([]);
          await check(width, height, ' with the hint to turn the phone');
        }
        await button(page, 'Trotzdem spielen').tap();
      }
      for (const [width, height] of [...SCREENS, ...LOW_SCREENS]) {
        await page.setViewportSize({ width, height });
        await expect(page.locator('.stick')).toBeVisible({ visible: hands === 'thumbs' });
        // The name of the place and other messages have gone by then.
        await expect.poll(() => unknownParts(page)).toEqual([]);
        await check(width, height);
      }
    });
  }

  test('on the way back from the settings the world behind the menu has not moved', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 360, height: 640 });
    const state = lessonAt('home');
    // Down here the cat would be behind the stick, which is gone while the menu is open.
    state.player.pos = { zone: 'camp', x: 5.5, y: 37.5 };
    await start(page, state);
    await page.touchscreen.tap(90, 12);
    await button(page, 'Trotzdem spielen').tap();
    await expect(page.locator('.stick')).toBeVisible();
    await button(page, 'Pause').tap();
    const menu = dialog(page, 'Pause');
    await expect(menu).toBeVisible();
    await settled(page);
    /** What can be seen of the world above and below the menu. */
    const around = async () => {
      const { y, height } = (await menu.boundingBox()) ?? { y: 0, height: 0 };
      expect(y).toBeGreaterThan(40);
      const clips = [
        { x: 0, y: 0, width: 360, height: y - 4 },
        { x: 0, y: y + height + 4, width: 360, height: 640 - y - height - 4 },
      ];
      const pictures = [];
      for (const clip of clips) pictures.push(await page.screenshot({ clip }));
      return pictures.map((picture) => picture.toString('base64'));
    };
    const before = await around();
    await button(page, 'Einstellungen').tap();
    await expect(menu).toBeHidden();
    await settled(page);
    await button(page, 'Zurück').tap();
    await expect(menu).toBeVisible();
    await settled(page);
    expect(await around()).toEqual(before);
  });
});
