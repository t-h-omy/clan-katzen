import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { content } from '../../src/game/content/index.ts';
import type { GameState } from '../../src/game/core/state.ts';
import { atDen } from '../fixtures/den.ts';
import { caught, lay, stock } from '../fixtures/game.ts';
import { beforeDawn, loaded, ofYesterday } from '../fixtures/loaded.ts';
import {
  button,
  importSave,
  misfits,
  overlaps,
  saveOf,
  SCALES,
  settled,
  SIZES,
  unreachable,
} from './helpers.ts';
import { cover, hudOf, spotOf, uncover } from './steering.ts';

async function start(page: Page, state: GameState) {
  await importSave(page, await saveOf(state));
  await button(page, 'Laden, Platz 1').click();
  await expect(hudOf(page)).toBeFocused();
  // The same spot may be pressed again in the game.
  await settled(page);
}
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name });
/** In the middle of the camp, away from every place. */
function outside(): GameState {
  const state = atDen(9, 600);
  state.player.pos = { zone: 'camp', x: 24, y: 20 };
  return state;
}

test('prey is handed in, one by one or all at once, and the pile feeds the cat', async ({
  page,
}) => {
  const state = loaded('pile', 9, 600);
  stock(state, 20);
  state.player.hunger = 40;
  await start(page, state);
  const hud = hudOf(page);
  await expect(hud).toContainText('Beute 4/4');
  await expect(hud).toContainText('Haufen 20 · ausreichend');
  await page.getByRole('button', { name: 'Beute abgeben' }).click();
  const pile = dialog(page, 'Frischbeutehaufen');
  const all = pile.getByRole('button', { name: 'Alles ablegen' });
  await expect(all).toBeFocused();
  await expect(pile).toContainText('20 Portionen · ausreichend');
  await expect(pile).toContainText('Heute versorgt: 0/16');
  await settled(page);

  await pile.getByRole('button', { name: 'Abgeben: Eichhörnchen' }).press('Enter');
  await expect(pile.getByRole('status')).toHaveText('2 Portionen abgegeben.');
  await expect(pile.getByRole('listitem')).toHaveCount(3);
  // The button is gone with its piece, so the keyboard goes on where most things happen.
  await expect(all).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(pile.getByRole('status')).toHaveText('5 Portionen abgegeben.');
  await expect(pile).toContainText('27 Portionen · gut');
  await expect(all).toBeDisabled();
  await expect(all).toHaveAccessibleDescription('Du trägst keine Beute.');
  await expect(pile.getByRole('button', { name: 'Schließen' })).toBeFocused();

  await pile.getByRole('button', { name: 'Fressen (1 Portion)' }).click();
  await expect(pile.getByRole('status')).toHaveText(
    'Du hast 1 Portion gefressen. Dein Hungerwert ist jetzt 80.',
  );
  // The last answer does not hide why there is nothing to hand in.
  await expect(pile.getByText('Du trägst keine Beute.')).toBeVisible();
  await expect(pile).toContainText('26 Portionen · gut');
  await page.keyboard.press('Escape');
  // It was opened with this button, which now says something else.
  await expect(page.getByRole('button', { name: 'Frischbeutehaufen ansehen' })).toBeFocused();
  await expect(hud).toContainText('Beute 0/4');
  await expect(hud).toContainText('Haufen 26 · gut');
});

test('a meal that the cat may regret asks first', async ({ page }) => {
  const state = loaded('pile', 9, 700);
  stock(state, 2);
  state.player.hunger = 100;
  await start(page, state);
  await page.keyboard.press('KeyI');
  const bag = dialog(page, 'Dein Beutel');
  await settled(page);
  const eat = bag.getByRole('button', { name: 'Fressen (1 Portion): Kaninchen' });
  await eat.press('Enter');
  const question = dialog(page, 'Trotzdem fressen?');
  await expect(question).toContainText('Die Jungen müssen zuerst versorgt werden.');
  await expect(question).toContainText('Wenn du jetzt frisst, sinkt dein Ruf um 3.');
  await expect(question).toContainText('Du bist satt.');
  await expect(question.getByRole('button', { name: 'Abbrechen' })).toBeFocused();
  await settled(page);
  await page.keyboard.press('Enter');
  await expect(question).toBeHidden();
  await expect(eat).toBeFocused();
  await expect(bag).toContainText('3 Portionen, bis übermorgen');

  await settled(page);
  await eat.press('Enter');
  await settled(page);
  await question.getByRole('button', { name: 'Fressen' }).click();
  await expect(bag.getByRole('status')).toHaveText(
    'Du hast 1 Portion gefressen. Dein Hungerwert ist jetzt 100.',
  );
  await expect(bag).toContainText('2 Portionen, bis übermorgen');
});

test('a fed cat is asked as well, and the key of the bag leaves the question alone', async ({
  page,
}) => {
  const state = loaded('pile', 9, 700);
  stock(state, 30);
  state.player.hunger = 100;
  await start(page, state);
  await page.keyboard.press('KeyI');
  const bag = dialog(page, 'Dein Beutel');
  await settled(page);
  const eat = bag.getByRole('button', { name: 'Fressen (1 Portion): Kaninchen' });
  await eat.press('Enter');
  const question = dialog(page, 'Trotzdem fressen?');
  await expect(question.getByRole('paragraph')).toHaveText([
    'Du bist satt. Diese Portion hilft dir jetzt nicht.',
  ]);
  await settled(page);
  for (const key of ['KeyI', 'KeyM', 'KeyE']) await page.keyboard.press(key);
  await settled(page);
  await expect(question).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(question).toBeHidden();
  await expect(eat).toBeFocused();
  await page.keyboard.press('KeyI');
  await expect(bag).toBeHidden();
  await expect(hudOf(page)).toBeFocused();
});

test('a nearly full pile takes what fits and says what stays', async ({ page }) => {
  const state = atDen(9, 600, 'pile');
  stock(state, 38);
  state.player.prey = [caught(state, 'rabbit'), caught(state), caught(state, 'vole')];
  await start(page, state);
  await page.keyboard.press('KeyE');
  const pile = dialog(page, 'Frischbeutehaufen');
  const room = 'Auf dem Haufen ist nur noch Platz für 2 Portionen.';
  await expect(pile.getByText(room)).toBeVisible();
  const rabbit = pile.getByRole('button', { name: 'Abgeben: Kaninchen' });
  await expect(rabbit).toBeDisabled();
  await expect(rabbit).toHaveAccessibleDescription(room);
  await settled(page);
  const all = pile.getByRole('button', { name: 'Alles ablegen' });
  await all.click();
  await expect(pile.getByRole('status')).toHaveText(
    '2 Portionen abgegeben. Der Rest bleibt in deinem Beutel.',
  );
  await expect(all).toBeDisabled();
  await expect(all).toHaveAccessibleDescription('Der Haufen ist voll.');
  await expect(hudOf(page)).toContainText('Beute 1/4');
});

test('an action that the game refuses gets an answer, each time anew', async ({ page }) => {
  const state = outside();
  state.player.prey = [caught(state, 'rabbit')];
  await start(page, state);
  await page.keyboard.press('KeyI');
  const bag = dialog(page, 'Dein Beutel');
  await settled(page);
  // The window has lost its focus, so nothing may change.
  await cover(page);
  const drop = bag.getByRole('button', { name: 'Ablegen: Kaninchen' });
  await drop.click();
  const answer = bag.getByText('Das geht gerade nicht.');
  await expect(answer).toBeVisible();
  const first = await answer.elementHandle();
  await settled(page);
  await drop.click();
  await expect.poll(() => first.evaluate((node) => node.isConnected)).toBe(false);
  await expect(answer).toBeVisible();
  await uncover(page);
  await settled(page);
  await drop.click();
  await expect(bag.getByRole('status')).toHaveText('Kaninchen abgelegt. Im Beutel: 0/4 Stücke.');
});

test('the bag opens and closes with its key, and what it drops can be taken again', async ({
  page,
}) => {
  const state = outside();
  state.player.prey = [caught(state, 'rabbit'), caught(state, 'vole')];
  await start(page, state);
  const bag = dialog(page, 'Dein Beutel');
  await page.keyboard.press('KeyI');
  await expect(bag.getByRole('button', { name: 'Schließen' })).toBeFocused();
  await settled(page);
  await page.keyboard.press('KeyI');
  await expect(bag).toBeHidden();
  await expect(hudOf(page)).toBeFocused();

  await button(page, 'Beutel').click();
  await expect(bag.getByRole('button', { name: 'Abgeben: Wühlmaus' })).toBeDisabled();
  await expect(bag).toContainText('Abgeben kannst du am Frischbeutehaufen.');
  await settled(page);
  await bag.getByRole('button', { name: 'Ablegen: Kaninchen' }).click();
  await expect(bag.getByRole('status')).toHaveText('Kaninchen abgelegt. Im Beutel: 1/4 Stücke.');
  await page.keyboard.press('Escape');
  await page.keyboard.press('KeyE');
  await expect(page.getByText('Kaninchen aufgenommen: 3 Portionen.')).toBeVisible();
  await expect(hudOf(page)).toContainText('Beute 2/4');
  await expect(page.locator('.prompt')).toBeHidden();
});

test('a click takes what is near, and says so if something is too far away', async ({ page }) => {
  const state = outside();
  const near = lay(state, 'mouse', { x: 0.8, y: 0.5 }).pos;
  const far = lay(state, 'frog', { x: 3, y: -1 }).pos;
  await start(page, state);
  await expect(page.getByRole('button', { name: 'Maus aufnehmen' })).toBeVisible();
  const away = spotOf(page, state, far);
  await page.mouse.click(away.x, away.y);
  await expect(page.getByText('Zu weit entfernt.')).toBeVisible();
  const here = spotOf(page, state, near);
  await page.mouse.click(here.x, here.y);
  await expect(page.getByText('Maus aufgenommen: 1 Portion.')).toBeVisible();
  await expect(hudOf(page)).toContainText('Beute 1/4');
});

test('news of the clan come by themselves, and the report waits in the pause', async ({ page }) => {
  await start(page, beforeDawn());
  const news = page.getByText('Tag 10 beginnt.');
  const next = page.getByText('In deinem Beutel verdorben: 1 Portion.');
  await expect(news).toBeVisible();
  await page.keyboard.press('Escape');
  // Under a panel nobody can read them, so they wait.
  await page.waitForTimeout(5500);
  await button(page, 'Tagesbericht').click();
  const report = dialog(page, 'Tagesbericht für Tag 9');
  await expect(report).toContainText('Versorgte Katzen');
  await expect(report.getByRole('button', { name: 'Zurück' })).toBeFocused();
  await settled(page);
  await page.keyboard.press('Enter');
  await expect(report).toBeHidden();
  await expect(button(page, 'Tagesbericht')).toBeFocused();
  await page.keyboard.press('Escape');
  await settled(page);
  await expect(news).toBeVisible();
  // One after another, so that there is time to read each of them.
  await expect(next).toBeHidden();
  await expect(next).toBeVisible({ timeout: 10_000 });
  await expect(news).toBeHidden();
  await expect(next).toBeHidden({ timeout: 10_000 });
});

test.describe('with touch', () => {
  test.use({ hasTouch: true, viewport: { width: 800, height: 600 } });

  test('a tap picks a herb, and the healer takes it', async ({ page }) => {
    const spot = content.herbSpots.find(({ id }) => id === 'marigold1');
    if (!spot) throw new Error('no herb');
    const state = atDen(9, 600);
    state.player.pos = { zone: spot.zone, x: spot.x + 0.8, y: spot.y + 0.6 };
    state.world.zones[spot.zone].visited = true;
    state.world.outsideSinceStep = state.world.activeStep;
    await start(page, state);
    const herb = spotOf(page, state, spot, 0.3);
    await page.touchscreen.tap(herb.x, herb.y);
    await expect(page.getByText('Ringelblume gesammelt.')).toBeVisible();
    await button(page, 'Beutel').tap();
    await expect(dialog(page, 'Dein Beutel')).toContainText('1/3 Bündel');

    const healer = loaded('healerDen', 9, 600);
    healer.herbStock = 11;
    await importSave(page, await saveOf(healer), 2);
    await button(page, 'Laden, Platz 2').tap();
    await settled(page);
    await page.getByRole('button', { name: 'Kräuter abgeben' }).tap();
    const den = dialog(page, 'Heilerbau');
    await expect(den).toContainText('Kräutervorrat: 11/12 Bündel');
    await settled(page);
    await den.getByRole('button', { name: 'Kräuter abgeben' }).tap();
    await expect(den.getByRole('status')).toHaveText(
      '1 Bündel abgegeben. Der Rest bleibt in deinem Beutel.',
    );
    await expect(den).toContainText('Kräutervorrat: 12/12 Bündel');
    await expect(den.getByRole('button', { name: 'Kräuter abgeben' })).toHaveAccessibleDescription(
      'Der Vorrat ist voll.',
    );
  });
});

/** An evening whose report has every line. */
function reported(): GameState {
  const state = atDen(9, 21 * 60);
  const { daily } = state.schedule;
  state.player.prey = [caught(state, 'rabbit', ofYesterday(state))];
  // Nine of the portions came from the player and from an emergency hunt.
  state.freshKill.push(...Array.from({ length: 9 }, () => caught(state)));
  daily.incoming.player += 5;
  daily.incoming.grant += 4;
  daily.reputation -= 3;
  state.schedule.emergencyDay = 9;
  return state;
}
/** The panel that is open, in each text size. */
async function fits(page: Page, what: string) {
  for (const scale of SCALES) {
    const where = `${what} at ${String(scale)} %`;
    await page.evaluate((share) => {
      document.documentElement.style.setProperty('--scale', String(share));
    }, scale / 100);
    expect(await misfits(page), where).toEqual([]);
    expect(await overlaps(page), where).toEqual([]);
    expect(await unreachable(page), where).toEqual([]);
  }
  await settled(page);
}

for (const [width, height] of SIZES) {
  test.describe(`at ${String(width)}×${String(height)}`, () => {
    test.use({ viewport: { width, height } });

    test('bag, question and pile fit', async ({ page }) => {
      const state = loaded('pile', 9, 700);
      stock(state, 2);
      state.player.hunger = 100;
      await start(page, state);
      await fits(page, 'HUD');
      await page.keyboard.press('KeyI');
      const bag = dialog(page, 'Dein Beutel');
      await expect(bag.getByRole('listitem')).toHaveCount(6);
      await fits(page, 'bag');
      await bag.getByRole('button', { name: 'Fressen (1 Portion): Kaninchen' }).click();
      const question = dialog(page, 'Trotzdem fressen?');
      await expect(question).toBeVisible();
      await fits(page, 'question');
      await question.getByRole('button', { name: 'Fressen' }).click();
      await expect(bag.getByRole('status')).toContainText('Du hast 1 Portion gefressen.');
      await fits(page, 'bag after the meal');
      await page.keyboard.press('Escape');

      await page.keyboard.press('KeyE');
      const pile = dialog(page, 'Frischbeutehaufen');
      await expect(pile).toBeVisible();
      await fits(page, 'pile');
      await pile.getByRole('button', { name: 'Alles ablegen' }).click();
      await expect(pile.getByRole('status')).toHaveText('6 Portionen abgegeben.');
      await fits(page, 'pile with prey');
    });

    test('the healer fits', async ({ page }) => {
      const state = loaded('healerDen', 9, 700);
      state.player.prey = [];
      state.player.hunger = 5;
      stock(state, 0);
      await start(page, state);
      await page.keyboard.press('KeyE');
      const den = dialog(page, 'Heilerbau');
      const ration = den.getByRole('button', { name: 'Notration nehmen' });
      await expect(ration).toBeVisible();
      await fits(page, 'healer');
      await ration.click();
      await expect(den.getByRole('status')).toContainText('Du hast die Notration gefressen.');
      await fits(page, 'healer after the ration');
    });

    test('morning, pause and report fit', async ({ page }) => {
      await start(page, reported());
      await page.keyboard.press('KeyE');
      await settled(page);
      await button(page, 'Bis zum Morgen schlafen').click();
      const morning = dialog(page, 'Ausgeschlafen');
      await expect(morning.getByRole('button', { name: 'Neuen Tag beginnen' })).toBeFocused();
      for (const line of ['Von dir gebracht', 'Aus der Notjagd', 'Verdorben', 'Dein Ruf'])
        await expect(morning).toContainText(line);
      await fits(page, 'morning');
      await page.keyboard.press('Enter');
      await page.keyboard.press('Escape');
      await expect(button(page, 'Tagesbericht')).toBeVisible();
      await fits(page, 'pause');
      await button(page, 'Tagesbericht').click();
      await expect(dialog(page, 'Tagesbericht für Tag 9')).toBeVisible();
      await fits(page, 'report');
    });
  });
}
