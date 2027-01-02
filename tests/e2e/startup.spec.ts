import type { Page, Route } from '@playwright/test';
import { expect } from '@playwright/test';
import { atDen } from '../fixtures/den.ts';
import { watchDrawing, watchFrameDrivers } from './frames.ts';
import { button, importSave, saveOf, settled } from './helpers.ts';
import { hudOf, pictured, runOn } from './steering.ts';
import { test } from './test.ts';

test('the build starts with one canvas, one frame driver and local files only', async ({
  page,
  baseURL,
}) => {
  const errors: string[] = [];
  const outside: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    // WebKit ignores this viewport key, Android needs it for the open keyboard.
    if (message.text().startsWith('Viewport argument key "interactive-widget"')) return;
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('request', (request) => {
    if (!/^(data|blob):/.test(request.url()) && !request.url().startsWith(baseURL ?? '')) {
      outside.push(request.url());
    }
  });
  const sample = await watchFrameDrivers(page);

  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Clan-Katzen' })).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(1);

  expect((await sample()).most).toBe(1);
  expect(errors).toEqual([]);
  expect(outside).toEqual([]);
});

test('behind a page of the menu nothing is drawn', async ({ page }) => {
  const drawn = await watchDrawing(page);
  await page.goto('./');
  await pictured(page);
  const before = await drawn();
  await runOn(page, 300);
  expect(await drawn(), 'behind the menu itself').toBeGreaterThan(before);
  await button(page, 'Einstellungen').click();
  await expect(page.getByRole('heading', { name: 'Einstellungen' })).toBeVisible();
  await runOn(page, 300);
  const covered = await drawn();
  await runOn(page, 300);
  // Without a graphics card such pictures would hold up everything that follows.
  expect(await drawn()).toBe(covered);
  await button(page, 'Zurück').click();
  await expect(page.getByRole('heading', { name: 'Clan-Katzen' })).toBeVisible();
  await expect.poll(drawn).toBeGreaterThan(covered);
});

test('the menu goes on with what another tab has saved since', async ({ page, context }) => {
  await importSave(page, await saveOf(atDen(10, 600)));
  await button(page, 'Zurück').click();
  await expect(button(page, 'Fortsetzen')).toBeEnabled();

  const other = await context.newPage();
  await importSave(other, await saveOf(atDen(12, 7 * 60)));
  await other.getByRole('dialog').getByRole('button', { name: 'Ersetzen' }).click();
  await expect(other.getByText('Platz 1 wurde importiert.')).toBeVisible();

  await page.bringToFront();
  await settled(page);
  await button(page, 'Fortsetzen').click();
  await expect(hudOf(page)).toBeFocused();
  await expect(hudOf(page)).toContainText('Tag 12');
});

/** Loads a game while this happens to the part of the page that draws. */
async function playBefore(page: Page, answer: (route: Route) => Promise<void>) {
  await page.route('**/stage-*.js', answer);
  await importSave(page, await saveOf(atDen(9, 600)));
  await button(page, 'Laden, Platz 1').click();
  await expect(hudOf(page)).toBeFocused();
}

test('the game waits for its picture and says so', async ({ page }) => {
  let arrive: () => void = () => undefined;
  const arrived = new Promise<void>((done) => {
    arrive = done;
  });
  await playBefore(page, async (route) => {
    await arrived;
    await route.continue();
  });
  const note = page.getByText('Der Wald wird geladen …');
  await expect(note).toBeVisible();
  // More than two minutes of the day, if they passed.
  await page.waitForTimeout(1500);
  await expect(hudOf(page)).toContainText('10:00');
  await expect(page.locator('.stage canvas')).toHaveCount(0);
  arrive();
  await expect(note).toBeHidden();
  // It goes on from there. A slow machine may look a little later.
  await expect(hudOf(page)).toContainText(/10:0[1-9]/);
});

test('a game without a picture leads to a new start of the page', async ({ page }) => {
  await page.route('**/stage-*.js', (route) => route.abort());
  await importSave(page, await saveOf(atDen(9, 600)));
  await button(page, 'Laden, Platz 1').click();
  await expect(page.getByRole('heading', { name: 'Hoppla, gestolpert!' })).toBeVisible();
  // The line has come back in the meantime.
  await page.unroute('**/stage-*.js');
  await button(page, 'Seite neu laden').click();
  await button(page, 'Fortsetzen').click();
  await expect(hudOf(page)).toContainText('Tag 9');
  await expect(page.locator('.stage canvas')).toHaveCount(1);
});

test('without a picture the menu says what helps', async ({ page }) => {
  await page.route('**/stage-*.js', (route) => route.abort());
  await page.goto('./');
  await expect(page.getByRole('alert')).toContainText('Die Grafik konnte nicht starten.');
  await page.unroute('**/stage-*.js');
  await button(page, 'Seite neu laden').click();
  await expect(page.locator('.stage canvas')).toHaveCount(1);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('missing files answer 404 instead of the start page', async ({ request }) => {
  expect((await request.get('./assets/missing.js')).status()).toBe(404);
});
