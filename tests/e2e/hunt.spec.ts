import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';
import type { TextKey } from '../../src/game/content/de.ts';
import { text } from '../../src/game/content/de.ts';
import type { GameState } from '../../src/game/core/state.ts';
import { bind, DEFAULT_BINDINGS } from '../../src/ui/bindings.ts';
import { before, PRIORITY } from '../fixtures/day.ts';
import { spotAt } from '../fixtures/den.ts';
import { caught, stock } from '../fixtures/game.ts';
import { hunting, lessonStep, preyOf } from '../fixtures/hunt.ts';
import {
  button,
  dialog,
  fits,
  pressEarly,
  settled,
  settledAwake,
  settledUnasked,
  SIZES,
  stored,
} from './helpers.ts';
import {
  byArrow,
  fingersOn,
  followArrow,
  hintOf,
  hudOf,
  metOf,
  middle,
  pawOf,
  reach,
  savedGame,
  saveNow,
  spotOf,
  start,
  taskOf,
  turnTo,
} from './steering.ts';
import { test } from './test.ts';

/** With one of those who eat first. */
const GUEST = new RegExp(
  `Mit (${PRIORITY.map((id) => text(`npc.${id}` as TextKey)).join('|')}) sprechen`,
);
const jump = (page: Page) => button(page, /Maus anspringen/);
const catchOf = (page: Page) => page.getByText('Maus gefangen: 1 Portion.');
const mentorOf = (page: Page) => dialog(page, 'Birkenfeder');
/** Only screen readers get the first words, the others see the nose. */
const PREY_AHEAD = 'Du riechst: Beute';

/** Nothing to catch anywhere near for half a minute. */
const inVain = (misses: number) =>
  hunting(0, ({ tutorial, world }) => {
    tutorial.misses = misses;
    tutorial.preyAtStep = world.activeStep + 600;
    world.zones.sand.prey = [];
  });
/** Where the prey is on the screen, in the middle of its body. */
const mouseOn = (page: Page, state: GameState) => {
  const [mouse] = preyOf(state);
  if (!mouse) throw new Error('no mouse');
  return spotOf(page, state, mouse.pos, 0.2);
};
/** Jumps, and waits until the cat could do so again. */
async function leap(page: Page) {
  await page.keyboard.press('Space');
  await expect(page.getByText('Daneben.')).toBeVisible();
  await page.waitForTimeout(700);
}

test('the second lesson leads to a real catch, after three misses with a word of help', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await start(page, before('way').now());
  const task = taskOf(page);
  await expect(task).toContainText('Folge Birkenfeder in die Sandkuhle.');
  await followArrow(page, hintOf(page, 'Drück Q und folge dem Pfeil zur Maus.'));
  // There is nothing to smell here yet, but the nose goes on while the cat walks.
  await page.keyboard.press('KeyQ');
  await expect(page.getByText('Hier riechst du nichts.')).toBeVisible();
  await followArrow(page, metOf(page, '✓ Wittern'));
  await page.keyboard.press('KeyC');
  await expect(task).toContainText('Drück C und lauf ein Stück durch den Sand.');
  // Forty steps of the game, there and back.
  const ways = ['KeyA', 'KeyD'];
  await expect(async () => {
    const [way = ''] = ways.splice(0, 1);
    ways.push(way);
    await page.keyboard.down(way);
    await page.waitForTimeout(700);
    await page.keyboard.up(way);
    expect(await task.textContent()).toContain('drück die Leertaste und spring!');
  }).toPass({ timeout: 60_000, intervals: [0] });

  const mentor = mentorOf(page);
  await expect(async () => {
    // On a slow machine she comes later than the jump, and then nobody can walk any more.
    if (await mentor.isVisible()) return;
    // Away from the mouse, which comes from the west.
    await page.keyboard.down('KeyD');
    await page.keyboard.press('Space');
    await page.waitForTimeout(700);
    await page.keyboard.up('KeyD');
    expect(await mentor.isVisible()).toBe(true);
  }).toPass({ timeout: 60_000, intervals: [0] });
  await expect(mentor).toContainText('Dreimal daneben, das kennt jede Katze.');
  await expect(mentor).toContainText(/Die Maus (sitzt|ist weg)/);
  const aid = mentor.getByRole('checkbox', { name: 'Jagd-Hilfe' });
  await expect(aid).not.toBeChecked();
  await expect(mentor.getByRole('button', { name: 'Weiter' })).toBeFocused();
  await settledUnasked(page);
  await page.keyboard.press('Enter');
  await expect(mentor).toBeHidden();
  await expect(hudOf(page)).toBeFocused();

  // Now the arrow shows the prey. Without help the jump itself is left to the player.
  const { steer, stop } = byArrow(page);
  await expect(async () => {
    await steer();
    // After three more misses the mentor comes again.
    if (await mentor.isVisible()) {
      await settledUnasked(page);
      await page.keyboard.press('Enter');
    }
    if (await jump(page).isVisible()) {
      await page.keyboard.press('Space');
      await page.waitForTimeout(700);
    }
    expect(await task.textContent()).toContain('Berichte Birkenfeder von deiner Jagd.');
  }).toPass({ timeout: 120_000, intervals: [40] });
  await stop();
  await expect(hudOf(page)).toContainText('Beute 1/4');
  // The word for it stays for only a second. The slot itself says so for good.
  await expect.poll(async () => (await savedGame(page)).player.prey.length).toBe(1);

  // The first catch is safe. Loaded again it counts only once.
  await page.reload();
  await button(page, 'Fortsetzen').click();
  await expect(hudOf(page)).toBeFocused();
  await expect(hudOf(page)).toContainText('Beute 1/4');
  await expect(task).toContainText('Berichte Birkenfeder von deiner Jagd.');
  const { player, settings, tutorial, chronicle } = await savedGame(page);
  expect(player.skills.hunt.xp).toBe(8);
  expect(player.prey).toMatchObject([{ kind: 'mouse', remainingPortions: 1 }]);
  expect(settings.huntAssist).toBe(false);
  expect(tutorial.misses).toBeGreaterThanOrEqual(3);
  expect(chronicle.achievements.map(({ id }) => id)).toContain('A01');

  await reach(page, /Mit Birkenfeder sprechen/);
  await page.keyboard.press('KeyE');
  await expect(mentor).toContainText('Deine erste Beute, Mondpfote.');
  await turnTo(page, mentor, 'Wir legen zuerst Beute für den Clan ab.');
  await turnTo(page, mentor, 'Danach darfst auch du fressen.');
  const done = dialog(page, 'Aufgabe erledigt');
  await turnTo(page, done, 'Die erste Jagd');
  await expect(done).toContainText('Gespeichert');
  await settled(page);
  await page.keyboard.press('Enter');
  await expect(task).toContainText('Geh mit Birkenfeder zurück ins Lager.');
});

test('the third lesson feeds the clan and ends the day, and the next morning is safe', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await start(page, before('home').now());
  const task = taskOf(page);
  await followArrow(page, hintOf(page, 'Leg deine Beute auf den Haufen.'));
  await reach(page, /Beute abgeben/);
  await page.keyboard.press('KeyE');
  const pile = dialog(page, 'Frischbeutehaufen');
  const stock = pile.locator('.stock');
  const portions = Number.parseInt(await stock.innerText());
  await settled(page);
  await page.keyboard.press('Enter');
  await expect(pile.getByRole('status')).toHaveText('1 Portion abgegeben.');
  await expect(stock).toContainText(`${String(portions + 1)} Portionen`);
  await page.keyboard.press('Escape');
  await expect(hudOf(page)).toContainText('Beute 0/4');

  await reach(page, GUEST);
  await page.keyboard.press('KeyE');
  const offer = button(page, /Etwas vom Haufen anbieten$/);
  await expect(offer).toBeFocused();
  await settled(page);
  await page.keyboard.press('Enter');
  await expect(offer).toBeHidden();
  await settled(page);
  await page.keyboard.press('KeyE');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await expect(task).toContainText('Friss jetzt selbst eine Portion.');
  await reach(page, /Frischbeutehaufen ansehen/);
  await page.keyboard.press('KeyE');
  await settled(page);
  await pile.getByRole('button', { name: 'Fressen (1 Portion)' }).click();
  const question = dialog(page, 'Trotzdem fressen?');
  const eaten = pile.getByText('Du hast 1 Portion gefressen.');
  await expect(question.or(eaten)).toBeVisible();
  if (await question.isVisible()) {
    await settled(page);
    await question.getByRole('button', { name: 'Fressen' }).click();
  }
  await expect(eaten).toBeVisible();
  await page.keyboard.press('Escape');

  await expect(task).toContainText('Erzähl Birkenfeder von deinem Tag.');
  await reach(page, /Mit Birkenfeder sprechen/);
  await page.keyboard.press('KeyE');
  await expect(dialog(page, 'Birkenfeder')).toContainText('Du hast gejagt und geteilt, Mondpfote.');
  await settled(page);
  await page.keyboard.press('KeyE');
  await expect(task).toContainText('Schlaf im Schülerbau bis zum Morgen.');
  await reach(page, /Schülerbau ansehen/);
  await page.keyboard.press('KeyE');
  const den = dialog(page, 'Schülerbau');
  await settled(page);
  await den.getByRole('button', { name: 'Bis zum Abend warten' }).click();
  const evening = dialog(page, 'Es ist Abend');
  await expect(evening).toBeVisible();
  await settledAwake(page);
  await page.keyboard.press('Enter');
  // The cat still stands at its den and can lie down right away.
  await expect(evening).toBeHidden();
  await settled(page);
  await den.getByRole('button', { name: 'Bis zum Morgen schlafen' }).click();
  const morning = dialog(page, 'Ausgeschlafen');
  await expect(morning).toContainText('Tag 2, 06:00 Uhr');
  await expect(morning).toContainText('Der Morgen ist gespeichert.');
  // The lesson ends here, and the report says so and what comes next.
  await expect(morning).toContainText('✓ Lektion geschafft: Für den Clan');
  await expect(morning).toContainText('Die nächste heißt „Das Kriegergesetz“.');
  await settled(page);

  // Back to the title and in again after a full reload: the same morning, and only once.
  const saved = await stored(page);
  await page.goto('./');
  await page.reload();
  expect(await stored(page)).toBe(saved);
  await button(page, 'Fortsetzen').click();
  await expect(hudOf(page)).toContainText('Tag 2');
  await expect(hudOf(page)).toContainText('06:0');
  await expect(task).toBeHidden();
  await page.keyboard.press('KeyJ');
  const book = dialog(page, 'Aufgaben');
  await expect(book.getByRole('listitem').filter({ hasText: 'erledigt' })).toHaveText([
    /Deine Schülerernennung/,
    /Die erste Jagd/,
    /Für den Clan/,
  ]);
  await expect(book).toContainText('Das Kriegergesetz');
  await expect(book).toContainText('Diese Lektion gibt es in dieser Version noch nicht.');
});

test('the prompt names the price, and a click on it jumps', async ({ page }) => {
  await start(page, hunting(2));
  await expect(jump(page)).toHaveAccessibleName('Leertaste Maus anspringen · 10 Ausdauer');
  await jump(page).click();
  await expect(catchOf(page)).toBeVisible();
  await expect(hudOf(page)).toBeFocused();
  await expect(jump(page)).toBeHidden();
});

test('a click on the mouse itself jumps at it, if it is near enough', async ({ page }) => {
  const far = hunting(5);
  await start(page, far);
  const there = await mouseOn(page, far);
  await page.mouse.click(there.x, there.y);
  await expect(page.getByText('Zu weit entfernt.')).toBeVisible();
  await page.waitForTimeout(700);
  await expect(page.getByText('Daneben.')).toBeHidden();

  const near = hunting(2, (state) => {
    state.player.facing = { x: 0, y: 1 };
  });
  await start(page, near, 2);
  const here = await mouseOn(page, near);
  await page.mouse.click(here.x, here.y);
  await expect(catchOf(page)).toBeVisible();
});

test('Tab leads to the buttons only while the cat stands, and every key leads back', async ({
  page,
}) => {
  await start(page, inVain(0));
  await page.keyboard.down('KeyA');
  await page.keyboard.press('Tab');
  await expect(hudOf(page)).toBeFocused();
  await page.keyboard.up('KeyA');
  await page.waitForTimeout(200);
  await page.keyboard.press('Tab');
  await expect(button(page, 'Karte')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Beutel')).toBeFocused();
  // Shift also makes the cat run, but here it belongs to the Tab after it.
  await page.keyboard.press('Shift+Tab');
  await expect(button(page, 'Karte')).toBeFocused();
  await page.keyboard.press('KeyD');
  await expect(hudOf(page)).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.getByText('Daneben.')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('Tab leads to no button during a run, whichever key changes the target', async ({ page }) => {
  const bindings = bind(DEFAULT_BINDINGS, 'cycle', { code: 'KeyX', label: 'X' });
  await page.goto('./');
  await page.evaluate((value) => {
    localStorage.setItem('clan-katzen.preferences', value);
  }, JSON.stringify({ bindings }));
  await start(page, inVain(0));
  await page.keyboard.down('KeyA');
  await page.keyboard.press('Tab');
  await expect(hudOf(page)).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.getByText('Daneben.')).toBeVisible();
  await page.keyboard.up('KeyA');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.waitForTimeout(200);
  await page.keyboard.press('Tab');
  await expect(button(page, 'Karte')).toBeFocused();
});

test('the mentor comes unasked, and whoever still jumps or clicks chooses nothing', async ({
  page,
}) => {
  const state = hunting(4, ({ player, tutorial }) => {
    // Away from the mouse.
    player.facing = { x: 1, y: 0 };
    tutorial.misses = 2;
  });
  await start(page, state);
  const mentor = mentorOf(page);
  await page.keyboard.press('Space');
  await expect(mentor).toBeVisible();
  // So long, as if all had gone at once. Even twice as long as other panels is too early.
  const settleMs = await mentor.evaluate((panel) =>
    Number(getComputedStyle(panel).getPropertyValue('--settle-ms')),
  );
  expect(settleMs).toBeGreaterThan(1000);
  const aid = mentor.getByRole('checkbox', { name: 'Jagd-Hilfe' });
  await pressEarly(mentor, async () => {
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    await aid.click();
  });
  await expect(mentor).toBeVisible();
  await expect(aid).not.toBeChecked();
  await expect(mentor).toContainText(/Die Maus sitzt im Westen, [56]\sFelder von dir\./);
  await expect(mentor.locator('.coach-where path')).toHaveAttribute('transform', /rotate\(270/);

  await settledUnasked(page);
  await aid.click();
  await expect(aid).toBeChecked();
  await mentor.getByRole('button', { name: 'Weiter' }).click();
  await expect(mentor).toBeHidden();
  await page.keyboard.press('Escape');
  await settled(page);
  await button(page, 'Spielhilfen').click();
  const aids = dialog(page, 'Spielhilfen');
  await expect(aids.getByRole('checkbox', { name: 'Jagd-Hilfe' })).toBeChecked();
});

test('Space belongs to the world after a click and to the button after a Tab', async ({ page }) => {
  await start(page, inVain(0));
  const fold = taskOf(page).getByRole('button', { name: /^Aufgabe (ein|aus)klappen$/ });
  await fold.click();
  await expect(fold).toHaveAccessibleName('Aufgabe ausklappen');
  await leap(page);
  await expect(fold).toHaveAccessibleName('Aufgabe ausklappen');
  await expect(page.getByText('Daneben.')).toBeHidden();

  await fold.focus();
  await page.keyboard.press('Space');
  await expect(fold).toHaveAccessibleName('Aufgabe einklappen');
  await page.waitForTimeout(500);
  await expect(page.getByText('Daneben.')).toBeHidden();
  await expect(fold).toBeFocused();
});

test('the nose shows prey in the air for a while and then rests', async ({ page }) => {
  await start(page, hunting(4));
  const smells = page.locator('.scents');
  await expect(smells).toBeEmpty();
  await page.keyboard.press('KeyQ');
  await expect(smells).toHaveText(PREY_AHEAD);
  await page.keyboard.press('KeyQ');
  await expect(smells).toBeEmpty();
  await page.keyboard.press('KeyQ');
  await expect(page.getByText('Deine Nase braucht einen Moment Ruhe.')).toBeVisible();
  // With few pictures in a second the game needs longer for the rest than the clock.
  await expect(async () => {
    await page.keyboard.press('KeyQ');
    await expect(smells).toHaveText(PREY_AHEAD, { timeout: 2000 });
  }).toPass();
  await expect(smells).toBeEmpty({ timeout: 20_000 });
});

test('a tired cat learns why it cannot jump', async ({ page }) => {
  await start(
    page,
    hunting(2, ({ player }) => {
      player.energy = 0;
    }),
  );
  const why = 'Du bist zu müde zum Springen.';
  await expect(button(page, `Leertaste ${why}`)).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator('.banner', { hasText: why })).toBeHidden();
  await page.keyboard.press('Space');
  await expect(page.locator('.banner', { hasText: why })).toBeVisible();
});

test('the aids are chosen in the pause and belong to the save', async ({ page }) => {
  await start(page, lessonStep('T03', 'give', 'gate'));
  await page.keyboard.press('Escape');
  await settled(page);
  await button(page, 'Spielhilfen').click();
  const aids = dialog(page, 'Spielhilfen');
  // Each switch has its box, also while it is off.
  await expect(aids.locator('.tick')).toHaveCount(2);
  for (const box of await aids.locator('.tick').all()) await expect(box).toBeVisible();
  await settled(page);
  await aids.getByRole('checkbox', { name: 'Jagd-Hilfe' }).click();
  await expect(aids.getByRole('checkbox', { name: 'Jagd-Hilfe' })).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(button(page, 'Spielhilfen')).toBeFocused();
  expect((await saveNow(page)).settings).toMatchObject({ huntAssist: true });
});

test('water gives stamina to a cat that stays, and not to one that leaves', async ({ page }) => {
  const state = lessonStep('T03', 'eat');
  state.player.pos = { ...spotAt('water') };
  // Nothing else gives stamina for a long while, or a slow machine would drink with all of it.
  Object.assign(state.player, { stamina: 30, regenAtStep: state.world.activeStep + 20_000 });
  await start(page, state);
  const drink = async () => {
    await page.keyboard.press('KeyE');
    await expect(dialog(page, 'Wasserstelle')).toBeVisible();
    await settled(page);
    await page.keyboard.press('Enter');
  };
  await drink();
  // At once, or a slow machine would press only after the two seconds. Into the water, which
  // holds the cat back.
  await page.keyboard.down('KeyS');
  await expect(page.getByText('Du bist zu früh weitergegangen.')).toBeVisible();
  await page.keyboard.up('KeyS');
  // On a slow machine it has gone too far all the same.
  const offer = button(page, /Wasserstelle ansehen/);
  await expect(async () => {
    if (!(await offer.isVisible())) await page.keyboard.press('KeyW');
    await expect(offer).toBeVisible({ timeout: 300 });
  }).toPass();
  await settled(page);
  await drink();
  await expect(page.getByText('Du trinkst. Bleib kurz stehen.')).toBeVisible();
  await expect(page.getByText('Das tut gut: 10 Ausdauer zurück.')).toBeVisible();
  await expect(taskOf(page)).toContainText('✓ Freiwillig: Trinken');
});

test('an answer that is not possible stays in sight and says why', async ({ page }) => {
  const state = lessonStep('T03', 'feed', 'pile');
  const kit = state.npcs['kit1'];
  if (!kit) throw new Error('no kit');
  state.player.pos = { ...kit.pos, x: kit.pos.x + 1 };
  stock(state, 0);
  await start(page, state);
  await page.keyboard.press('KeyE');
  const talk = page.getByRole('dialog');
  const offer = talk.getByRole('button', { name: 'Etwas vom Haufen anbieten' });
  const later = talk.getByRole('button', { name: 'Vielleicht später' });
  await expect(later).toBeFocused();
  await expect(offer).toHaveAttribute('aria-disabled', 'true');
  await expect(offer).toHaveAccessibleDescription(/Auf dem Haufen liegt nichts Frisches mehr\./);
  await settled(page);
  await offer.click({ force: true });
  await expect(talk).toBeVisible();
  await later.press('Enter');
  await expect(talk).toBeHidden();
});

test.describe('with touch', () => {
  test.use({ hasTouch: true, viewport: { width: 640, height: 360 } });

  test('one thumb is enough for scent, sneaking and the jump', async ({ page }) => {
    await start(page, hunting(2));
    await page.touchscreen.tap(320, 12);
    const [nose, sneak, paw] = [button(page, 'Wittern'), button(page, 'Schleichen'), pawOf(page)];
    // No words for what the lit paw already says.
    await expect(jump(page)).toBeHidden();
    await expect(paw).toHaveClass(/lit/);
    await expect(paw.locator('.cost')).toHaveText('10');
    await expect(paw).toHaveAccessibleName('Springen: Maus, 10 Ausdauer');
    await nose.tap();
    await expect(nose).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.scents')).toHaveText(PREY_AHEAD);
    await sneak.tap();
    await expect(sneak).toHaveAttribute('aria-pressed', 'true');
    await paw.tap();
    await expect(catchOf(page)).toBeVisible();
    await expect(paw).not.toHaveClass(/lit/);

    // A key brings the words back, with the key in them.
    await page.keyboard.press('KeyC');
    await expect(taskOf(page)).toContainText('Berichte Birkenfeder von deiner Jagd.');
    await expect(paw).toBeHidden();
  });

  test('a tap on the mouse jumps at it, and the mentor lets nobody stand up', async ({ page }) => {
    const near = hunting(2, (state) => {
      state.player.facing = { x: 0, y: 1 };
    });
    await start(page, near);
    const { x, y } = await mouseOn(page, near);
    await page.touchscreen.tap(x, y);
    await expect(catchOf(page)).toBeVisible();

    await start(page, inVain(5), 2);
    await page.touchscreen.tap(320, 12);
    const sneak = button(page, 'Schleichen');
    await sneak.tap();
    await expect(sneak).toHaveAttribute('aria-pressed', 'true');
    await pawOf(page).tap();
    const mentor = mentorOf(page);
    await expect(mentor).toContainText('Nicht aufgeben.');
    await settledUnasked(page);
    await mentor.getByRole('button', { name: 'Weiter' }).tap();
    await expect(mentor).toBeHidden();
    await expect(sneak).toHaveAttribute('aria-pressed', 'true');
  });

  test('two thumbs with several fingers sneak up and catch', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Only Chromium offers several real fingers.');
    await start(page, hunting(5));
    await page.touchscreen.tap(320, 12);
    const paw = pawOf(page);
    await button(page, 'Schleichen').tap();
    const stick = await middle(page.locator('.stick'));
    const fingers = await fingersOn(page);
    // This stays. The word for the catch is gone before a busy machine has looked for it.
    const caught = hintOf(page, 'Berichte Birkenfeder von deiner Jagd.');
    await expect(async () => {
      if (await caught.isVisible()) return;
      await fingers.press(1, stick);
      await fingers.move(1, { x: stick.x - 50, y: stick.y });
      await expect(paw).toHaveClass(/lit/, { timeout: 8000 });
      await fingers.press(2, await middle(paw));
      await fingers.lift();
      await expect(caught).toBeVisible({ timeout: 1500 });
    }).toPass({ timeout: 60_000 });
  });
});

test.describe('on a phone', () => {
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    'Only Chromium can do without a mouse.',
  );
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 640, height: 360 } });

  test('what was tapped off looks like the other buttons again', async ({ page }) => {
    await start(page, hunting(2));
    expect(await page.evaluate(() => matchMedia('(hover: hover)').matches)).toBe(false);
    await page.touchscreen.tap(320, 12);
    const [sneak, sprint] = [button(page, 'Schleichen'), button(page, 'Sprinten')];
    const looks = (part: Locator) =>
      part.evaluate((element) => {
        const { borderColor, color } = getComputedStyle(element);
        return { borderColor, color };
      });
    const off = await looks(sprint);
    await sneak.tap();
    await expect(sneak).toHaveAttribute('aria-pressed', 'true');
    const on = await looks(sneak);
    expect(on.borderColor).toBe(on.color);
    expect(on).not.toEqual(off);
    await settled(page);
    await sneak.tap();
    await expect(sneak).toHaveAttribute('aria-pressed', 'false');
    expect(await looks(sneak)).toEqual(off);
  });
});

for (const [width, height] of SIZES) {
  test.describe(`at ${String(width)}×${String(height)}`, () => {
    test.use({ hasTouch: true, viewport: { width, height } });

    test('everything about the hunt fits', async ({ page }) => {
      test.setTimeout(240_000);
      const state = hunting(2, (now) => {
        const { x, y } = now.player.pos;
        const { sand } = now.world.zones;
        sand.ground = [{ item: caught(now, 'mouse'), pos: { zone: 'sand', x: x + 0.4, y } }];
        // It stays as long as the looks at all sizes take on a slow machine.
        sand.prey = sand.prey.map((mouse) => ({ ...mouse, untilStep: mouse.untilStep + 1000 }));
      });
      await start(page, state);
      await page.keyboard.press('KeyQ');
      await expect(page.locator('.scents')).toHaveText(PREY_AHEAD);
      await expect(jump(page)).toBeVisible();
      await expect(button(page, /Maus aufnehmen/)).toBeVisible();
      await fits(page, 'prompts');
      await page.touchscreen.tap(width / 2, 12);
      if (height > width) await fits(page, 'thumbs and the hint about the screen');
      if (height > width) await button(page, 'Trotzdem spielen').tap();
      await expect(pawOf(page)).toHaveClass(/lit/);
      await fits(page, 'thumbs');
      const spots = [await spotOf(page, state, state.player.pos, 0.4), await mouseOn(page, state)];
      for (const { x, y } of spots) {
        const cover = await page.evaluate(
          (at) => document.elementFromPoint(at.x, at.y)?.closest('.hud > *')?.className,
          { x, y },
        );
        expect(cover).toBeUndefined();
      }
    });

    test('the panels of the first hunting day fit', async ({ page }) => {
      test.setTimeout(240_000);
      await start(page, inVain(2));
      await page.keyboard.press('Space');
      await expect(mentorOf(page)).toContainText('Dreimal daneben');
      await fits(page, 'help of the mentor');
      await settledUnasked(page);
      await page.keyboard.press('Escape');
      await settled(page);
      await page.keyboard.press('Escape');
      await expect(dialog(page, 'Pause')).toBeVisible();
      await fits(page, 'pause');
      await button(page, 'Spielhilfen').click();
      await expect(dialog(page, 'Spielhilfen')).toBeVisible();
      await fits(page, 'aids');

      await start(page, before('night').now(), 2);
      await page.keyboard.press('KeyE');
      const den = dialog(page, 'Schülerbau');
      await expect(den).toBeVisible();
      await settled(page);
      await den.getByRole('button', { name: 'Bis zum Morgen schlafen' }).press('Enter');
      await expect(dialog(page, 'Ausgeschlafen')).toContainText('Lektion geschafft');
      await fits(page, 'morning after the lesson');
    });

    test('water and a locked answer fit', async ({ page }) => {
      test.setTimeout(240_000);
      const state = lessonStep('T03', 'feed');
      stock(state, 0);
      state.player.pos = { ...spotAt('water') };
      await start(page, state);
      await page.keyboard.press('KeyE');
      await expect(dialog(page, 'Wasserstelle')).toBeVisible();
      await fits(page, 'water');

      const kit = state.npcs['kit1'];
      if (!kit) throw new Error('no kit');
      state.player.pos = { ...kit.pos, x: kit.pos.x + 1 };
      await start(page, state, 2);
      await page.keyboard.press('KeyE');
      await expect(page.locator('[id^="lock-"]')).toBeVisible();
      await fits(page, 'locked answer');
    });
  });
}
