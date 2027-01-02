import type { Page } from '@playwright/test';
// Not the one of the other tests: here Phaser throws on purpose.
import { expect, test } from '@playwright/test';
import { atDen } from '../fixtures/den.ts';
import { button, dialog, heading, holdStorage, importSave, saveOf, settled } from './helpers.ts';
import { hudOf, pictured, runOn, start } from './steering.ts';
import { thrownIn } from './test.ts';

const STUMBLED = 'Hoppla, gestolpert!';

/** What the page and its picture measure, in CSS pixels. */
const sizes = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('.stage canvas');
    const { width = 0, height = 0 } = canvas?.getBoundingClientRect() ?? {};
    return {
      page: [innerWidth, innerHeight],
      shown: [width, height],
      drawn: [canvas?.width, canvas?.height],
    };
  });
/** The picture is as large as the page, also in its own pixels. */
const fillsPage = async (page: Page) => {
  const { page: room, shown, drawn } = await sizes(page);
  return String(shown) === String(room) && String(drawn) === String(room);
};
/** Takes the graphics card away from the game, and perhaps gives it back. */
const card = (page: Page, what: 'loseContext' | 'restoreContext') =>
  page.evaluate((deed) => {
    const canvas = document.querySelector<HTMLCanvasElement>('.stage canvas');
    const scope = window as unknown as { lost?: WEBGL_lose_context | null | undefined };
    scope.lost ??= (canvas?.getContext('webgl') ?? canvas?.getContext('webgl2'))?.getExtension(
      'WEBGL_lose_context',
    );
    if (!scope.lost) throw new Error('no graphics card');
    scope.lost[deed]();
  }, what);
/** How many different colors the picture has. An empty one has only one or two. */
const colors = async (page: Page) => {
  const picture = await page.screenshot({ clip: { x: 200, y: 100, width: 300, height: 120 } });
  return page.evaluate(async (encoded) => {
    const bytes = Uint8Array.from(atob(encoded), (sign) => sign.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext('2d');
    context?.drawImage(image, 0, 0);
    const data = context?.getImageData(0, 0, image.width, image.height).data;
    return new Set(new Uint32Array(data?.buffer ?? new ArrayBuffer(0))).size;
  }, picture.toString('base64'));
};

test('the picture follows a phone that is turned, at whatever moment', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await start(page, atDen(3, 600));
  for (const [width, height] of [
    [740, 360],
    [360, 740],
    [740, 360],
  ] as const) {
    await page.setViewportSize({ width, height });
    // A phone tells this before the next picture or after it.
    await page.evaluate(() => screen.orientation.dispatchEvent(new Event('change')));
    await expect.poll(() => fillsPage(page)).toBe(true);
    await runOn(page, 700);
    expect(await fillsPage(page)).toBe(true);
  }
});

test('the picture survives a moment without any room', async ({ page, context }) => {
  const thrown = thrownIn(context);
  await start(page, atDen(3, 600));
  const room = (style: string) =>
    page.evaluate((css) => {
      document.querySelector('.stage')?.setAttribute('style', css);
    }, style);
  for (const style of ['display: none', 'height: 0', 'width: 0.4px']) {
    await room(style);
    await runOn(page, 300);
  }
  await room('');
  await expect.poll(() => fillsPage(page)).toBe(true);
  await runOn(page, 300);
  expect(await colors(page)).toBeGreaterThan(20);
  expect(thrown).toEqual([]);
});

test('the picture starts as soon as there is room for it', async ({ page, context }) => {
  const thrown = thrownIn(context);
  await page.addInitScript(() => {
    const style = new CSSStyleSheet();
    style.replaceSync('.stage { height: 0 }');
    document.adoptedStyleSheets = [style];
  });
  await page.goto('./');
  await expect(heading(page, 'Clan-Katzen')).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(page.locator('.stage canvas')).toHaveCount(0);
  await page.evaluate(() => {
    document.adoptedStyleSheets = [];
  });
  await expect.poll(() => fillsPage(page)).toBe(true);
  expect(thrown).toEqual([]);
});

test('without a graphics card for a moment the game waits, and then looks as before', async ({
  page,
}) => {
  await start(page, atDen(3, 600));
  const before = await colors(page);
  await card(page, 'loseContext');
  const away = dialog(page, 'Das Spiel wartet');
  await expect(away).toBeVisible();
  const clock = await page.locator('.hud-time').textContent();
  // Whoever wants to go on cannot, and an empty picture would be as white as paper.
  await settled(page);
  await button(page, 'Weiterspielen').click();
  await page.waitForTimeout(1500);
  await expect(away).toBeVisible();
  await expect(page.locator('.stage canvas')).toBeHidden();
  expect(await page.locator('.hud-time').textContent()).toBe(clock);
  await card(page, 'restoreContext');
  await settled(page);
  await button(page, 'Weiterspielen').click();
  await expect(away).toBeHidden();
  await pictured(page);
  await expect.poll(() => colors(page)).toBeGreaterThan(before / 2);
  await runOn(page, 1000);
  // A panel that was open goes on by itself.
  await page.keyboard.press('Escape');
  const pause = dialog(page, 'Pause');
  await expect(pause).toBeVisible();
  await card(page, 'loseContext');
  await page.waitForTimeout(500);
  await card(page, 'restoreContext');
  await settled(page);
  await button(page, 'Fortsetzen').click();
  await expect(pause).toBeHidden();
  await runOn(page, 1000);
});

test('a graphics card that comes back late brings the game back as it was', async ({ page }) => {
  await start(page, atDen(3, 600));
  await card(page, 'loseContext');
  const away = dialog(page, 'Das Spiel wartet');
  await expect(away).toBeVisible();
  const clock = await page.locator('.hud-time').textContent();
  await expect(heading(page, STUMBLED)).toBeVisible({ timeout: 15_000 });
  // The keys belong to the page now.
  await settled(page);
  await page.keyboard.press('Tab');
  await expect(button(page, 'Seite neu laden')).toBeFocused();
  await card(page, 'restoreContext');
  await expect(heading(page, STUMBLED)).toBeHidden();
  await expect(away).toBeVisible();
  expect(await page.locator('.hud-time').textContent()).toBe(clock);
  await settled(page);
  await button(page, 'Weiterspielen').click();
  await expect(away).toBeHidden();
  await pictured(page);
  await expect.poll(() => colors(page)).toBeGreaterThan(20);
  await runOn(page, 1000);
});

test('the menu does without a graphics card, and only a game needs it', async ({ page }) => {
  await importSave(page, await saveOf(atDen(3, 600)));
  await button(page, 'Zurück').click();
  await settled(page);
  await button(page, 'Neues Spiel').click();
  await expect(heading(page, 'Deine Katze')).toBeVisible();
  await pictured(page);
  await card(page, 'loseContext');
  // Longer than anybody waits for it.
  await page.waitForTimeout(7000);
  await expect(heading(page, 'Deine Katze')).toBeVisible();
  await button(page, 'Zurück').click();
  await expect(page.getByText('Die Grafik konnte nicht starten.')).toBeVisible();
  await settled(page);
  await button(page, 'Fortsetzen').click();
  await expect(heading(page, STUMBLED)).toBeVisible();
  await page.waitForTimeout(3000);
  await card(page, 'restoreContext');
  // Not a minute has passed behind the page.
  await expect(page.locator('.hud-time')).toContainText('10:00');
  await pictured(page);
});

test('without a graphics card for good the page offers a new start', async ({ page }) => {
  await start(page, atDen(3, 600));
  // Nobody waits for the last save either if the storage does not answer.
  await page.keyboard.press('KeyW');
  await holdStorage(page);
  await card(page, 'loseContext');
  await expect(heading(page, STUMBLED)).toBeVisible({ timeout: 15_000 });
  await settled(page);
  await button(page, 'Seite neu laden').click();
  await expect(heading(page, 'Clan-Katzen')).toBeVisible();
  await button(page, 'Fortsetzen').click();
  await expect(hudOf(page)).toBeFocused();
  await pictured(page);
});

for (const { what, broken, kind } of [
  // The card is gone while Phaser starts, and back for the second try.
  { what: 'a start that fails once', broken: 1, kind: 'webgl' },
  { what: 'a graphics card that never works', broken: 99, kind: '2d' },
] as const) {
  test(`${what} still leads to a picture`, async ({ page }) => {
    await page.addInitScript((times) => {
      type Link = (this: WebGLRenderingContext, program: WebGLProgram) => void;
      const kind: { linkProgram: Link } = WebGLRenderingContext.prototype;
      const native = kind.linkProgram;
      let left = times;
      const spoiled = new WeakSet<WebGLRenderingContext>();
      kind.linkProgram = function (program) {
        if (!spoiled.has(this) && left > 0) {
          left -= 1;
          spoiled.add(this);
        }
        if (spoiled.has(this)) throw new Error('broken on purpose');
        native.call(this, program);
      };
    }, broken);
    await start(page, atDen(3, 600));
    await expect.poll(() => fillsPage(page)).toBe(true);
    expect(
      await page.evaluate((name) => {
        const canvas = document.querySelector<HTMLCanvasElement>('.stage canvas');
        return canvas?.getContext(name) !== null;
      }, kind),
    ).toBe(true);
    await expect.poll(() => colors(page)).toBeGreaterThan(20);
    await expect(page.locator('.stage canvas')).toHaveCount(1);
  });
}
