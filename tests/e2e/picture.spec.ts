import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import type { PreyActor, Vec2 } from '../../src/game/core/state.ts';
import { hunting, mouseAt, pointOf } from '../fixtures/hunt.ts';
import { spotOf, start } from './steering.ts';
import { test } from './test.ts';

/** How many points of the screen look clearly different in the second picture. */
const apart = (page: Page, one: Buffer, other: Buffer) =>
  page.evaluate(
    async (pictures) => {
      const [before, after] = await Promise.all(
        pictures.map(async (picture) => {
          const bytes = Uint8Array.from(atob(picture), (sign) => sign.charCodeAt(0));
          const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
          const canvas = document.createElement('canvas');
          Object.assign(canvas, { width: image.width, height: image.height });
          const context = canvas.getContext('2d');
          context?.drawImage(image, 0, 0);
          return context?.getImageData(0, 0, image.width, image.height).data ?? [];
        }),
      );
      let count = 0;
      for (let at = 0; before && after && at < before.length; at += 4) {
        const shift = [0, 1, 2].map((tone) =>
          Math.abs((before[at + tone] ?? 0) - (after[at + tone] ?? 0)),
        );
        if (shift.reduce((sum, value) => sum + value, 0) > 60) count += 1;
      }
      return count;
    },
    [one.toString('base64'), other.toString('base64')],
  );

/**
 * The screen around the world is made of text. The world itself is one picture, so only its
 * points tell whether something is there.
 */
test('the world shows the mouse, where a jump leads, and its trail to the nose alone', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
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
  const pictureOf = (middle: Vec2, width: number, height: number) => {
    const state = stateOf();
    const from = spotOf(page, state, { x: middle.x - width / 2, y: middle.y - height / 2 });
    const to = spotOf(page, state, { x: middle.x + width / 2, y: middle.y + height / 2 });
    const clip = { ...from, width: to.x - from.x, height: to.y - from.y };
    return page.screenshot({ clip });
  };
  const look = async (slot: number, changes?: Partial<PreyActor>) => {
    await start(page, stateOf(changes), slot);
    const trail = () => pictureOf({ x: mouse.x, y: y + 2.7 }, 1, 3);
    const seen = {
      animal: await pictureOf({ x: mouse.x, y: y - 0.2 }, 1, 1),
      jump: await pictureOf({ x: x - 1, y: y - 0.4 }, 0.8, 1.6),
      trail: await trail(),
    };
    await page.keyboard.press('KeyQ');
    // The world gives way to what the nose finds.
    await page.waitForTimeout(400);
    return { ...seen, smelled: await trail() };
  };
  const [full, empty, turned] = [
    await look(1, {}),
    await look(2),
    await look(3, { facing: { x: -1, y: 0 } }),
  ];
  // The ring around a target counts here too. Only the mouse itself can turn.
  expect(await apart(page, full.animal, empty.animal), 'mouse and ring').toBeGreaterThan(300);
  expect(await apart(page, full.animal, turned.animal), 'turned mouse').toBeGreaterThan(50);
  expect(await apart(page, full.jump, empty.jump), 'jump').toBeGreaterThan(40);
  expect(await apart(page, full.trail, empty.trail), 'trail without the nose').toBe(0);
  expect(await apart(page, full.smelled, empty.smelled), 'trail').toBeGreaterThan(200);
});
