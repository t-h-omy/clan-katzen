import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { questOf } from '../fixtures/day.ts';
import { pointOf } from '../fixtures/hunt.ts';
import { lessonAt } from '../fixtures/lesson.ts';
import { button, fits, openQuick, settled, SIZES } from './helpers.ts';
import {
  hudOf,
  keysOn,
  onOwnCat,
  pawOf,
  pictured,
  playBall,
  saveNow,
  spotOf,
  start,
  taskOf,
  thumbOn,
} from './steering.ts';
import { test } from './test.ts';

/**
 * Whoever is eight years old reads about a hundred words in a minute. Every word on the way to
 * running, sneaking and jumping then takes 38 seconds, also those that nobody has to read.
 * Twenty are left for playing. That is more than three times what `ball-play.test.ts` needs.
 */
const MOST_WORDS = 63;

/** Everything that can be read now, line by line. Labels for screen readers do not count. */
const linesOn = (page: Page) =>
  page.evaluate(() => {
    const lines: string[] = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const line = walk.currentNode.textContent?.trim() ?? '';
      const part = walk.currentNode.parentElement;
      // The note about the saves says by itself that it is for parents.
      const skipped = 'kbd, .spoken, script, style, .notice.calm';
      if (!line || !part?.checkVisibility() || part.closest(skipped)) continue;
      // Boxes of one pixel are only read aloud.
      if (part.getBoundingClientRect().width > 1) lines.push(line);
    }
    return lines;
  });
const wordsIn = (line: string) => line.split(/\s+/).filter((word) => /\p{L}/u.test(word)).length;

for (const { how, width, height, hasTouch } of [
  { how: 'thumbs in landscape', width: 800, height: 360, hasTouch: true },
  { how: 'thumbs upright', width: 360, height: 640, hasTouch: true },
  { how: 'the keyboard', width: 1280, height: 720, hasTouch: false },
]) {
  test.describe(`with ${how}`, () => {
    test.use({ viewport: { width, height }, hasTouch });

    test('a new cat runs, sneaks and jumps after two presses and few words', async ({
      page,
      browserName,
    }) => {
      test.skip(
        hasTouch && browserName !== 'chromium',
        'Only Chromium offers a finger that stays.',
      );
      const lines = new Set<string>();
      const read = async () => {
        for (const line of await linesOn(page)) lines.add(line);
      };
      const press = async (name: string) => {
        await settled(page);
        await (hasTouch ? button(page, name).tap() : button(page, name).click());
      };
      await page.goto('./');
      await expect(button(page, 'Neues Spiel')).toBeEnabled();
      await read();
      await press('Neues Spiel');
      await expect(button(page, 'Los geht’s!')).toBeVisible();
      await read();
      await press('Los geht’s!');
      await expect(taskOf(page)).toBeVisible();
      await pictured(page);
      await read();

      await playBall(
        page,
        async (deed) => {
          await read();
          if (!hasTouch) await page.keyboard.press(deed === 'sneak' ? 'KeyC' : 'Space');
          else if (deed === 'sneak') await button(page, 'Schleichen').tap();
          else await pawOf(page).tap();
        },
        hasTouch ? await thumbOn(page) : keysOn(page),
      );
      const words = [...lines].reduce((sum, line) => sum + wordsIn(line), 0);
      test.info().annotations.push({ type: 'words', description: String(words) });
      expect(words, [...lines].join(' | ')).toBeLessThanOrEqual(MOST_WORDS);

      await button(page, 'Pause').press('Enter');
      const state = await saveNow(page);
      expect(questOf(state, 'T01')).toMatchObject({
        stepIndex: 3,
        objectives: { chase: 3, stalk: 1000, pounce: 2, name: 0 },
      });
      // All of it was play: no strength is gone, and nobody has counted a miss.
      expect(state.player.stamina).toBe(100);
      expect(state.tutorial.misses).toBe(0);
    });
  });
}

test('the arrow keys run as well, without any setting', async ({ page }) => {
  await openQuick(page);
  await settled(page);
  await button(page, 'Los geht’s!').click();
  await expect(taskOf(page)).toContainText('Lauf mit den Pfeiltasten zum Moosball!');
  await page.keyboard.down('ArrowRight');
  await expect(taskOf(page).locator('.step.done')).toHaveCount(1);
  await page.keyboard.up('ArrowRight');
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true, viewport: { width: 800, height: 360 } });

  test('a tap on the ball itself jumps at it', async ({ page }) => {
    const state = lessonAt('pounce');
    const ball = pointOf('ball4');
    state.player.pos = { ...ball, x: ball.x - 1.8 };
    await start(page, state);
    const { x, y } = await spotOf(page, state, ball, 0.3);
    await page.touchscreen.tap(x, y);
    await expect(taskOf(page).locator('.step.done')).toHaveCount(1);
  });
});

test.describe('on every screen', () => {
  // Chrome on a phone in landscape leaves only so little height under its address bar.
  const LOW = [740, 290] as const;

  for (const [width, height] of [...SIZES, LOW]) {
    for (const hasTouch of [true, false]) {
      const by = hasTouch ? 'thumbs' : 'keys';
      test.describe(`${String(width)}×${String(height)} with ${by}`, () => {
        test.use({ hasTouch, viewport: { width, height } });

        test('each control of the first minute has its place', async ({ page }) => {
          test.setTimeout(120_000);
          for (const [at, stage] of (['chase', 'stalk', 'pounce'] as const).entries()) {
            const state = lessonAt(stage);
            if (stage === 'pounce') {
              const ball = pointOf('ball4');
              state.player.pos = { ...ball, x: ball.x - 1.8 };
            }
            await start(page, state, at + 1);
            if (hasTouch) await page.touchscreen.tap(width / 4, 12);
            await expect(page.locator('.stick')).toHaveCount(hasTouch ? 1 : 0);
            await fits(page, stage);
            expect(await onOwnCat(page, state), stage).toEqual([]);
            await expect(hudOf(page)).toBeVisible();
          }
        });
      });
    }
  }
});
