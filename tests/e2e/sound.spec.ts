import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { sliceGame } from '../fixtures/game.ts';
import { lessonAt } from '../fixtures/lesson.ts';
import { listenTo } from './ear.ts';
import { button, settled } from './helpers.ts';
import { cover, start, uncover } from './steering.ts';
import { test } from './test.ts';

/** Quieter than this nobody hears anything. */
const SILENCE = 0.0001;
/** The game builds its music and sounds first, and a busy machine needs a while for that. */
const BUILT = { timeout: 45_000 };
test.describe.configure({ timeout: 180_000 });
const slider = (page: Page, name: string) => page.getByRole('slider', { name, exact: true });
/**
 * Moves a slider down to this value without a rest. Steps that come from the test one by one
 * would be rests themselves on a slow machine.
 */
const slideDown = (field: Locator, to: number) =>
  field.evaluate(async (input: HTMLInputElement, end) => {
    for (let value = 100; value >= end; value -= 5) {
      // React has put a setter of its own on the slider, which would hide the change from it.
      Reflect.set(HTMLInputElement.prototype, 'value', String(value), input);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((done) => setTimeout(done, 20));
    }
  }, to);
type Listener = Awaited<ReturnType<typeof listenTo>>;
/** What is heard for a reason. Now and then a bird calls from the wood. */
const told = async (ear: Listener) => (await ear.cues()).filter((cue) => cue !== 'bird');
/** The next sound and all that come with it. One question too soon would miss the rest. */
async function heardNext(page: Page, ear: Listener) {
  const heard: string[] = [];
  await expect(async () => {
    heard.push(...(await told(ear)));
    expect(heard).not.toEqual([]);
  }).toPass({ timeout: 15_000 });
  await settled(page);
  return [...heard, ...(await told(ear))];
}

test('the page is silent until the first press, then the forest sounds', async ({ page }) => {
  const ear = await listenTo(page);
  await page.goto('./');
  await expect(button(page, 'Neues Spiel')).toBeVisible();
  await page.mouse.move(200, 200);
  await settled(page);
  expect(await ear.devices()).toBe(0);
  await button(page, 'Einstellungen').click();
  await expect.poll(ear.level, BUILT).toBeGreaterThan(SILENCE);
  await expect.poll(ear.loops, BUILT).toEqual(['ambience/wind', 'music/forest']);
  expect(await ear.devices()).toBe(1);
});

test('steps, the nose and a panel are heard, each with its own sound', async ({ page }) => {
  const ear = await listenTo(page);
  await start(page, sliceGame());
  // The clan waits for the new name of the cat.
  await expect.poll(ear.loops, BUILT).toContain('music/ceremony');
  await told(ear);
  await settled(page);
  // A cat that stands makes no sound.
  expect(await told(ear)).toEqual([]);

  // To and fro, or a wall would end the walk. On a slow machine no more than one paw is heard
  // with every picture.
  const walked: string[] = [];
  const ways = ['KeyA', 'KeyD'];
  const stepsIn = (sounds: string[]) => sounds.filter((sound) => sound.endsWith('.walk')).length;
  await expect(async () => {
    const [way = ''] = ways.reverse();
    await page.keyboard.down(way);
    await page.waitForTimeout(700);
    await page.keyboard.up(way);
    const sounds = await told(ear);
    walked.push(...sounds);
    // One for each press would not be a walk yet.
    expect(stepsIn(sounds)).toBeGreaterThan(1);
    expect(stepsIn(walked)).toBeGreaterThan(4);
  }).toPass();
  // The ball of moss lies close by and rustles when a paw hits it.
  for (const step of walked) expect(step).toMatch(/^(soil|grass|stone)\.walk$|^(met|rustle)$/);
  await settled(page);
  await told(ear);

  // The rules say that the nose is at work, the screen that a panel is open.
  await page.keyboard.press('KeyQ');
  expect(await heardNext(page, ear)).toEqual(['smell']);
  await page.keyboard.press('KeyQ');
  expect(await heardNext(page, ear)).toEqual(['smellOff']);
  await page.keyboard.press('Escape');
  expect(await heardNext(page, ear)).toEqual(['open']);
});

test('the volume stays as the player has left it, and mute means silence', async ({ page }) => {
  const ear = await listenTo(page);
  await page.goto('./');
  await button(page, 'Einstellungen').click();
  await expect.poll(ear.level, BUILT).toBeGreaterThan(SILENCE);
  await slider(page, 'Musik').focus();
  for (let count = 0; count < 3; count += 1) await page.keyboard.press('ArrowLeft');
  await expect(slider(page, 'Musik')).toHaveAttribute('aria-valuetext', '65 %');
  await ear.cues();
  await slider(page, 'Geräusche').press('ArrowRight');
  // A sample of the new loudness.
  await expect.poll(ear.cues, BUILT).toContain('press');

  const mute = page.getByRole('checkbox', { name: 'Stumm' });
  await mute.check();
  await expect.poll(ear.level).toBe(0);
  await page.reload();
  await expect(mute).toBeChecked();
  await expect(slider(page, 'Musik')).toHaveValue('65');
  await expect(slider(page, 'Geräusche')).toHaveValue('95');
  await button(page, 'Zurück').click();
  await button(page, 'Einstellungen').click();
  await settled(page);
  // Nobody hears it, so nothing is rendered either.
  expect(await ear.devices()).toBe(0);
  await mute.uncheck();
  await expect.poll(ear.level, BUILT).toBeGreaterThan(SILENCE);
});

test('a finger that only scrolls across a slider leaves the volume alone', async ({ page }) => {
  await page.goto('./');
  await button(page, 'Einstellungen').click();
  const music = slider(page, 'Musik');
  await expect(music).toHaveValue('80');
  const finger = { pointerId: 7, pointerType: 'touch' };
  // It moves the slider first, and then the browser takes it away to scroll the page.
  await music.dispatchEvent('pointerdown', finger);
  await music.fill('20');
  await expect(music).toHaveValue('20');
  await music.dispatchEvent('pointercancel', finger);
  await expect(music).toHaveValue('80');
  await music.dispatchEvent('pointerdown', finger);
  await music.fill('35');
  await music.dispatchEvent('pointerup', finger);
  await expect(music).toHaveValue('35');
  await page.reload();
  await expect(music).toHaveValue('35');
});

test('a slider sounds once it rests, and not for a finger that only scrolls', async ({ page }) => {
  const ear = await listenTo(page);
  await page.goto('./');
  await button(page, 'Einstellungen').click();
  await expect.poll(ear.level, BUILT).toBeGreaterThan(SILENCE);
  await settled(page);
  await ear.cues();
  const effects = slider(page, 'Geräusche');
  const finger = { pointerId: 7, pointerType: 'touch' };
  await effects.dispatchEvent('pointerdown', finger);
  await effects.fill('20');
  await effects.dispatchEvent('pointercancel', finger);
  await expect(effects).toHaveValue('90');
  await settled(page);
  // It may also rest there for a while before it scrolls.
  await effects.dispatchEvent('pointerdown', finger);
  await effects.fill('25');
  await settled(page);
  await effects.dispatchEvent('pointercancel', finger);
  await expect(effects).toHaveValue('90');
  await settled(page);
  expect(await told(ear)).toEqual([]);
  // As long as it stays nothing has been decided yet.
  await effects.dispatchEvent('pointerdown', finger);
  await effects.fill('60');
  await settled(page);
  expect(await told(ear)).toEqual([]);
  await effects.dispatchEvent('pointerup', finger);
  expect(await heardNext(page, ear)).toEqual(['press']);
  // A real way along the slider has many values and is heard at its end alone.
  await slideDown(effects, 20);
  await expect(effects).toHaveValue('20');
  expect(await heardNext(page, ear)).toEqual(['press']);
});

test('another window makes the game silent', async ({ page }) => {
  const ear = await listenTo(page);
  await start(page, sliceGame());
  await expect.poll(ear.level, BUILT).toBeGreaterThan(SILENCE);
  await cover(page);
  await expect.poll(ear.level).toBe(0);
  // In sight again, while the player still works in the other window.
  await page.evaluate(() => {
    document.hasFocus = () => false;
    Reflect.deleteProperty(document, 'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await settled(page);
  expect(await ear.level()).toBe(0);
  await uncover(page);
  await expect.poll(ear.level, BUILT).toBeGreaterThan(SILENCE);
});

test('an achievement is heard when it comes into sight, and only once', async ({ page }) => {
  const ear = await listenTo(page);
  const state = lessonAt('home');
  state.chronicle.achievements = [];
  await start(page, state);
  const award = page.getByText('Erfolg: Wächter des Waldes');
  let times = 0;
  const isHeard = async () => {
    times += (await ear.cues()).filter((cue) => cue === 'award').length;
    return times;
  };
  // The first steps bring it.
  await page.keyboard.down('KeyA');
  await expect(award).toBeVisible();
  await page.keyboard.up('KeyA');
  await expect.poll(isHeard, BUILT).toBe(1);
  for (const key of ['KeyI', 'KeyM']) {
    await page.keyboard.press(key);
    await expect(award).toBeHidden();
    await settled(page);
    await page.keyboard.press(key);
    await expect(award).toBeVisible();
    await settled(page);
  }
  expect(await isHeard()).toBe(1);
});

test('without sound the game goes on and offers to try it again', async ({ page }) => {
  const ear = await listenTo(page, { isBroken: true });
  await page.setViewportSize({ width: 640, height: 360 });
  await start(page, sliceGame());
  await page.keyboard.press('Escape');
  const note = page.getByText('Der Browser spielt gerade keinen Ton.');
  // Nobody has to scroll to learn about it.
  await expect(note).toBeInViewport({ ratio: 1 });
  await settled(page);
  await button(page, 'Ton noch einmal starten').click();
  await expect(note).toBeVisible();
  await ear.repair();
  await button(page, 'Ton noch einmal starten').click();
  await expect(note).toBeHidden();
  await expect.poll(ear.level, BUILT).toBeGreaterThan(SILENCE);
});
