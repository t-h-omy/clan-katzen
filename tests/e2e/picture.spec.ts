import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import type { GameState, PreyActor, Vec2 } from '../../src/game/core/state.ts';
import { atDen } from '../fixtures/den.ts';
import { hunting, mouseAt, pointOf } from '../fixtures/hunt.ts';
import { lessonAt } from '../fixtures/lesson.ts';
import { setScale, settled } from './helpers.ts';
import { runOn, spotOf, start } from './steering.ts';
import { test } from './test.ts';

/**
 * The screen around the world is made of text. The world itself is one picture, so only its
 * points tell whether something is there.
 */
type Points = readonly (readonly [red: number, green: number, blue: number])[];
/** The world around this place while the cat stands, so many tiles wide and high. */
async function pointsAt(page: Page, state: GameState, middle: Vec2, width: number, height: number) {
  const from = await spotOf(page, state, { x: middle.x - width / 2, y: middle.y - height / 2 });
  const to = await spotOf(page, state, { x: middle.x + width / 2, y: middle.y + height / 2 });
  const clip = { ...from, width: to.x - from.x, height: to.y - from.y };
  const picture = await page.screenshot({ clip });
  const data = await page.evaluate(async (encoded) => {
    const bytes = Uint8Array.from(atob(encoded), (sign) => sign.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width: image.width, height: image.height });
    const context = canvas.getContext('2d');
    context?.drawImage(image, 0, 0);
    return [...(context?.getImageData(0, 0, image.width, image.height).data ?? [])];
  }, picture.toString('base64'));
  return Array.from({ length: data.length / 4 }, (_, point) => {
    const [red = 0, green = 0, blue = 0] = data.slice(point * 4, point * 4 + 3);
    return [red, green, blue] as const;
  });
}
/** How many points look clearly different in the second picture. */
const apart = (one: Points, other: Points) =>
  one.filter((point, index) => {
    const shift = point.map((tone, part) => Math.abs(tone - (other[index]?.[part] ?? 0)));
    return shift.reduce((sum, value) => sum + value, 0) > 60;
  }).length;
/** How bright the points are, from 0 to 255, the darkest first. */
const lightsOf = (points: Points) =>
  points
    .map(([red, green, blue]) => 0.2126 * red + 0.7152 * green + 0.0722 * blue)
    .sort((one, other) => one - other);
const meanOf = (lights: readonly number[]) =>
  lights.reduce((sum, light) => sum + light, 0) / lights.length;

// Each of these tests starts the game several times, and a busy machine needs long for that.
test.describe.configure({ timeout: 180_000 });
// Fireflies and the wind would change the picture all the time.
test.use({ contextOptions: { reducedMotion: 'reduce' } });

test('the world shows the mouse, where a jump leads, and its trail to the nose alone', async ({
  page,
}) => {
  const { x, y } = pointOf('lessonStart');
  const mouse = { x: x - 2, y };
  const stateOf = (changes?: Partial<PreyActor>) =>
    hunting(2, ({ tutorial, world }) => {
      world.activeStep += 60;
      const untilStep = world.activeStep + 1000;
      tutorial.preyAtStep = untilStep;
      const trail = [3.9, 3.1, 2.3, 1.5].map((south, index) => ({
        x: mouse.x,
        y: y + south,
        step: (index + 1) * 10,
      }));
      world.zones.sand.prey = changes ? [mouseAt(mouse, { trail, untilStep, ...changes })] : [];
    });
  const look = async (slot: number, changes?: Partial<PreyActor>) => {
    await start(page, stateOf(changes), slot);
    const trail = () => pointsAt(page, stateOf(), { x: mouse.x, y: y + 2.7 }, 1, 3);
    const seen = {
      animal: await pointsAt(page, stateOf(), { x: mouse.x, y: y - 0.2 }, 1, 1),
      jump: await pointsAt(page, stateOf(), { x: x - 1, y: y - 0.4 }, 0.8, 1.6),
      trail: await trail(),
    };
    await page.keyboard.press('KeyQ');
    await expect(page.locator('.scents')).toContainText(changes ? 'Beute' : 'nichts');
    // The world gives way to what the nose finds.
    await runOn(page, 400);
    return { ...seen, smelled: await trail() };
  };
  const [full, empty, turned] = [
    await look(1, {}),
    await look(2),
    await look(3, { facing: { x: -1, y: 0 } }),
  ];
  // The ring around a target counts here too. Only the mouse itself can turn.
  expect(apart(full.animal, empty.animal), 'mouse and ring').toBeGreaterThan(300);
  expect(apart(full.animal, turned.animal), 'turned mouse').toBeGreaterThan(50);
  expect(apart(full.jump, empty.jump), 'jump').toBeGreaterThan(40);
  expect(apart(full.trail, empty.trail), 'trail without the nose').toBe(0);
  expect(apart(full.smelled, empty.smelled), 'trail').toBeGreaterThan(200);
});

for (const { edge, cat, other, mark } of [
  { edge: 'upper', cat: { x: 45.5, y: 3.5 }, other: { x: 41.5, y: 3.5 } },
  { edge: 'left', cat: { x: 2.5, y: 18.5 }, other: { x: 2.5, y: 15.5 } },
  // An own mark is shown there as well, and the cat comes out below it.
  { edge: 'right', cat: { x: 60.5, y: 3.5 }, other: { x: 56.5, y: 3.5 }, mark: 'elderDen' },
]) {
  test(`at the ${edge} edge of the map the own cat really stands beside the display`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 640, height: 360 });
    await page.goto('./');
    // With letters this large the task would lie over it there.
    await setScale(page, 150);
    /** The same piece of the world while the cat stands at this place. */
    const look = async (slot: number, pos: Vec2) => {
      const state = hunting(2, ({ tutorial, world, player }) => {
        tutorial.preyAtStep = world.activeStep + 1000;
        world.zones.sand.prey = [];
        if (mark) {
          world.discoveries.push(mark);
          world.target = { zone: 'camp', place: mark };
        }
        Object.assign(player.pos, pos);
        Object.assign(player.appearance, { baseColor: 'white', pattern: 'solid' });
      });
      await start(page, state, slot);
      await expect(page.locator('.goal')).toBeVisible({ visible: mark !== undefined });
      return pointsAt(page, state, { x: cat.x, y: cat.y - 0.5 }, 1, 1);
    };
    const [full, empty] = [await look(1, cat), await look(2, other)];
    expect(apart(full, empty)).toBeGreaterThan(150);
    const bright = (points: Points) => lightsOf(points).filter((light) => light > 170).length;
    expect(bright(full) - bright(empty)).toBeGreaterThan(80);
  });
}

test('at night the ground is dark, and even a black cat of one’s own stands out', async ({
  page,
}) => {
  const look = async (slot: number, minute: number) => {
    const state = atDen(9, minute);
    // Alone in the sand.
    const here = pointOf('lessonStart');
    state.player.pos = here;
    Object.assign(state.player.appearance, { baseColor: 'black', pattern: 'solid' });
    await start(page, state, slot);
    return {
      ground: lightsOf(await pointsAt(page, state, { x: here.x + 2.5, y: here.y }, 2, 2)),
      cat: lightsOf(await pointsAt(page, state, { x: here.x, y: here.y - 0.5 }, 1, 1.3)),
    };
  };
  const [day, night] = [await look(1, 720), await look(2, 1380)];
  expect(meanOf(night.ground)).toBeLessThan(0.6 * meanOf(day.ground));
  // The moon draws a line along its back, its ears and its tail.
  const ground = night.ground.at(-20) ?? 255;
  expect(night.cat.filter((light) => light > 1.4 * ground).length).toBeGreaterThan(60);
});

test('light falls onto the high rock while the clan celebrates there', async ({ page }) => {
  const look = async (slot: number, stage: 'naming' | 'home') => {
    const state = lessonAt(stage);
    const here = lessonAt('naming').player.pos;
    state.player.pos = here;
    await start(page, state, slot);
    // The sand beside the rock, where nobody stands.
    return pointsAt(page, state, { x: here.x + 3.6, y: here.y - 2.7 }, 1.4, 1.4);
  };
  const [feast, later] = [await look(1, 'naming'), await look(2, 'home')];
  expect(meanOf(lightsOf(feast))).toBeGreaterThan(meanOf(lightsOf(later)) + 8);
});

test('a heart rises from a cat that has become a closer friend', async ({ page }) => {
  const state = atDen(4, 720, 'pile');
  const friend = Object.values(state.npcs)
    .filter(({ id, pos }) => pos.zone === 'camp' && id !== 'leader')
    .sort((a, b) => a.pos.x + a.pos.y - b.pos.x - b.pos.y)[0];
  if (!friend) throw new Error('no cat');
  Object.assign(friend, { relationship: 19, bondToday: 0, talksToday: 0 });
  state.player.pos = { zone: 'camp', x: friend.pos.x + 1, y: friend.pos.y };
  const above = () => pointsAt(page, state, { x: friend.pos.x, y: friend.pos.y - 1.9 }, 1, 1);
  const talk = page.getByRole('dialog');
  // It rises for a second and a bit. A busy machine may miss that and looks once more.
  const seen: number[] = [];
  for (const slot of [1, 2, 3]) {
    await start(page, state, slot);
    await page.keyboard.press('KeyE');
    await expect(talk).toBeVisible();
    while (await talk.isVisible()) {
      await settled(page);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(50);
    }
    const during = await above();
    await runOn(page, 1500);
    const after = await above();
    seen.push(apart(during, after));
    // Nothing else moves above the head.
    expect(apart(after, await above())).toBe(0);
    if (Math.max(...seen) > 200) break;
  }
  expect(Math.max(...seen)).toBeGreaterThan(200);
});
