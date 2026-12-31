import type { Locator, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { tickAt } from '../../src/game/core/clock.ts';
import type { GameState } from '../../src/game/core/state.ts';
import { caught, sliceGame } from '../fixtures/game.ts';
import { lessonAt } from '../fixtures/lesson.ts';
import { beforeDawn } from '../fixtures/loaded.ts';
import { walkingGame } from '../fixtures/walk.ts';
import {
  button,
  createCat,
  fillDisk,
  importSave,
  misfits,
  overlaps,
  saveOf,
  SCALES,
  setScale,
  settled,
  SIZES,
  stored,
  unreachable,
} from './helpers.ts';
import { atOnce, hudOf, middle, spotOf } from './steering.ts';

const taskOf = (page: Page) => page.getByRole('region', { name: 'Aufgaben' });
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
async function start(page: Page, state: GameState) {
  await importSave(page, await saveOf(state));
  await button(page, 'Laden, Platz 1').click();
  await expect(hudOf(page)).toBeFocused();
  await settled(page);
}
/** Turns the page, but not so fast that it counts as the second half of a press. */
async function turnTo(page: Page, talk: Locator, words: string) {
  await settled(page);
  await page.keyboard.press('KeyE');
  await expect(talk).toContainText(words);
}

/** The keys for each direction of the arrow, clockwise from north. */
const KEYS = ['W', 'WD', 'D', 'DS', 'S', 'SA', 'A', 'AW'];
/** Walks like a player who looks at nothing but the arrow. */
async function followArrow(page: Page, until: Locator) {
  let held = '';
  const hold = async (keys: string) => {
    for (const key of held) if (!keys.includes(key)) await page.keyboard.up(`Key${key}`);
    for (const key of keys) if (!held.includes(key)) await page.keyboard.down(`Key${key}`);
    held = keys;
  };
  await expect(async () => {
    const angle = await page.evaluate(() => {
      const arrow = document.querySelector('.task .arrow path');
      return /rotate\((\d+)/.exec(arrow?.getAttribute('transform') ?? '')?.[1];
    });
    // It rests for a moment while the banner shows what has just been done.
    await hold((angle !== undefined && KEYS[Number(angle) / 45]) || '');
    expect(await until.isVisible()).toBe(true);
  }).toPass({ timeout: 60_000, intervals: [40] });
  await hold('');
}

test('the first lesson leads by its arrow from the new cat to the saved report', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await createCat(page, 'Mond');
  const task = taskOf(page);
  await expect(task).toContainText('Lauf mit W, A, S und D durchs Lager.');
  // Back and forth for four seconds of the game, which take longer where drawing is slow.
  const ways = ['KeyS', 'KeyW'];
  await expect(async () => {
    const [way = ''] = ways.splice(0, 1);
    ways.push(way);
    await page.keyboard.down(way);
    await page.waitForTimeout(1000);
    await page.keyboard.up(way);
    expect(await task.textContent()).toContain('✓ Laufen');
  }).toPass({ timeout: 60_000, intervals: [0] });
  await expect(task).toContainText('Geh zum Hochstein und sprich mit Eschenstern.');
  // Every game earns this one at once, but nothing gets ahead of the ceremony.
  const award = page.getByText('Erfolg: Wächter des Waldes');
  await expect(award).toBeHidden();

  await followArrow(page, button(page, /Mit Eschenstern sprechen/));
  await page.keyboard.press('KeyE');
  const leader = dialog(page, 'Eschenstern');
  await expect(leader).toContainText('Heute beginnt dein Weg als Schüler des DonnerClans.');
  await turnTo(page, leader, 'Von nun an trägst du den Namen Mondpfote.');
  await turnTo(page, leader, '3/3');
  const ready = leader.getByRole('button', { name: 'Ich bin bereit.' });
  await expect(ready).toBeFocused();
  // Turning pages never answers a question.
  await turnTo(page, leader, '3/3');
  await expect(ready).toBeVisible();
  await settled(page);
  await page.keyboard.press('Enter');
  await expect(leader).toContainText('Schülerkatze');
  await expect(leader.locator('.name-card')).toContainText('Mondpfote');
  const mentor = dialog(page, 'Birkenfeder');
  await turnTo(page, mentor, 'deine Mentorin');
  await turnTo(page, mentor, '3/3');
  await settled(page);
  await page.keyboard.press('KeyE');
  await expect(mentor).toBeHidden();
  await expect(hudOf(page)).toBeFocused();
  await expect(award).toBeVisible();

  for (const [index, place] of ['Frischbeutehaufen', 'Heilerbau', 'Schülerbau'].entries()) {
    const met = `✓ ${place} · ${String(index + 1)}/3`;
    await followArrow(page, task.locator('.task-met', { hasText: met }));
  }
  await expect(task).toContainText('Berichte Birkenfeder. Sie wartet beim Frischbeutehaufen.');
  await followArrow(page, button(page, /Mit Birkenfeder sprechen/));
  await page.keyboard.press('KeyE');
  await expect(mentor).toContainText('Gut gemacht, Mondpfote.');
  await turnTo(page, mentor, '2/2');
  const done = dialog(page, 'Aufgabe erledigt');
  await turnTo(page, done, 'Deine Schülerernennung');
  await expect(done).toContainText('Gespeichert');
  await settled(page);
  await page.keyboard.press('Enter');
  await expect(done).toBeHidden();
  await expect(hudOf(page)).toBeFocused();
  await expect(task).toBeHidden();

  // All of it is on disk, and reading about it repeats nothing.
  const saved = await stored(page);
  await page.goto('./');
  await button(page, 'Fortsetzen').click();
  await expect(hudOf(page)).toBeFocused();
  await page.keyboard.press('KeyJ');
  const book = dialog(page, 'Aufgaben');
  await expect(book.getByRole('listitem')).toHaveText([
    /Deine Schülerernennung, erledigt/,
    /Wächter des Waldes.*Tag 1/,
  ]);
  await page.keyboard.press('KeyJ');
  await expect(book).toBeHidden();
  await expect(award).toBeHidden();
  expect(await stored(page)).toBe(saved);
});

test('a held or hurried key turns no page that nobody has read', async ({ page }) => {
  await start(page, lessonAt('naming'));
  const talk = dialog(page, 'Eschenstern');
  await page.keyboard.down('KeyE');
  await expect(talk).toContainText('1/3');
  for (let count = 0; count < 8; count += 1) {
    await page.waitForTimeout(100);
    await page.keyboard.down('KeyE');
  }
  await expect(talk).toContainText('1/3');
  await page.keyboard.up('KeyE');
  await atOnce(page, async () => {
    await page.keyboard.press('KeyE');
    await page.keyboard.press('KeyE');
  });
  await expect(talk).toContainText('2/3');
  // The same for a double click, which would hit the question that comes next.
  const next = talk.getByRole('button', { name: 'Weiter' });
  await settled(page);
  await atOnce(page, () => next.dblclick());
  await expect(talk).toContainText('3/3');
  await expect(talk.getByRole('button', { name: 'Ich bin bereit.' })).toBeVisible();
  // The key that has turned the pages leaves the answer to the player.
  await settled(page);
  await page.keyboard.press('KeyE');
  await settled(page);
  await expect(talk).toContainText('3/3');

  // Escape is no answer either. The cat asks again from the start.
  await page.keyboard.press('Escape');
  await expect(talk).toBeHidden();
  await expect(taskOf(page)).toContainText('Geh zum Hochstein und sprich mit Eschenstern.');
  await settled(page);
  await page.keyboard.press('KeyE');
  await expect(talk).toContainText('1/3');
});

test('a page belongs to the press that began on it, by key or by mouse', async ({ page }) => {
  await start(page, lessonAt('naming'));
  await page.keyboard.press('KeyE');
  const talk = dialog(page, 'Eschenstern');
  await expect(talk).toContainText('1/3');
  const next = talk.getByRole('button', { name: 'Weiter' });
  const click = async () => {
    const { x, y } = await middle(next);
    await page.mouse.click(x, y);
  };
  // Both in the same moment, so the second one cannot have been meant for the new page.
  await settled(page);
  await atOnce(page, async () => {
    await page.keyboard.press('KeyE');
    await click();
  });
  await settled(page);
  await expect(talk).toContainText('2/3');
  await page.keyboard.press('Escape');
  await settled(page);
  await page.keyboard.press('KeyE');
  await settled(page);
  await atOnce(page, async () => {
    await click();
    await page.keyboard.press('KeyE');
  });
  await settled(page);
  await expect(talk).toContainText('2/3');

  // The page goes on under a button that is still down.
  await page.keyboard.press('Escape');
  await settled(page);
  await page.keyboard.press('KeyE');
  await settled(page);
  await next.hover();
  await page.mouse.down();
  await page.keyboard.press('KeyE');
  await expect(talk).toContainText('2/3');
  await settled(page);
  await page.mouse.up();
  await settled(page);
  await expect(talk).toContainText('2/3');

  // A press on the words leaves the keys with the button.
  await talk.locator('.talk-words').click();
  await expect(next).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(talk).toContainText('3/3');
});

test('the way back of the browser ends a talk and otherwise pauses the game', async ({ page }) => {
  await start(page, lessonAt('naming'));
  await page.keyboard.press('KeyE');
  const talk = dialog(page, 'Eschenstern');
  await expect(talk).toBeVisible();
  await page.goBack();
  await expect(talk).toBeHidden();
  await expect(hudOf(page)).toBeFocused();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goBack();
  const pause = dialog(page, 'Pause');
  await expect(pause.getByRole('button', { name: 'Speichern' })).toBeEnabled();
});

test('a report that cannot be saved holds the game, tells why and tries again', async ({
  page,
}) => {
  await start(page, lessonAt('report'));
  await fillDisk(page);
  await page.keyboard.press('KeyE');
  const mentor = dialog(page, 'Birkenfeder');
  await turnTo(page, mentor, '2/2');
  const done = dialog(page, 'Aufgabe erledigt');
  await turnTo(page, done, 'Deine Schülerernennung');
  await expect(done.getByRole('alert')).toContainText('Der Speicher ist voll.');
  const retry = done.getByRole('button', { name: 'Erneut versuchen' });
  await expect(retry).toBeFocused();
  await page.keyboard.press('Escape');
  await settled(page);
  await expect(done).toBeVisible();

  const download = page.waitForEvent('download');
  await done.getByRole('button', { name: 'Notexport' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.json$/);
  await expect(done.getByRole('status')).toHaveText('Die Datei wurde erstellt.');
  await done.getByRole('button', { name: 'Hauptmenü' }).click();
  const question = page.getByRole('dialog', { name: 'Ohne Speichern beenden?' });
  await settled(page);
  await question.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(question).toBeHidden();
  await settled(page);
  await retry.click();
  await expect(done.getByRole('alert')).toContainText('Der Speicher ist voll.');

  await page.evaluate(() => {
    (window as unknown as { full: boolean }).full = false;
  });
  await settled(page);
  await retry.click();
  await expect(done).toContainText('Gespeichert');
  const next = done.getByRole('button', { name: 'Weiter' });
  await expect(next).toBeFocused();
  await settled(page);
  await page.keyboard.press('Enter');
  await expect(done).toBeHidden();
  await page.reload();
  await button(page, 'Fortsetzen').click();
  await expect(hudOf(page)).toBeFocused();
  await expect(taskOf(page)).toBeHidden();
});

test('the questbook, a key and the own mark take turns in leading the arrow', async ({ page }) => {
  await start(page, lessonAt('home'));
  const task = taskOf(page);
  const aim = task.locator('.task-aim');
  await expect(aim).toContainText('Frischbeutehaufen');
  await expect(task).toContainText('Sieh dir drei Orte im Lager an. 0/3');
  await page.keyboard.press('KeyF');
  await expect(page.getByText('Nächstes Ziel: Heilerbau.')).toBeVisible();
  await expect(aim).toContainText('Heilerbau');

  await task.getByRole('button', { name: /^Aufgaben öffnen/ }).click();
  const book = dialog(page, 'Aufgaben');
  const show = (place: string) =>
    book.getByRole('button', { name: `Route anzeigen: ${place}`, exact: true });
  await expect(show('Heilerbau')).toHaveAttribute('aria-pressed', 'true');
  await settled(page);
  await show('Schülerbau').click();
  await expect(book.getByRole('status')).toHaveText(
    'Der Pfeil führt dich jetzt hierhin: Schülerbau.',
  );
  await expect(show('Schülerbau')).toHaveAttribute('aria-pressed', 'true');
  await expect(show('Heilerbau')).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Escape');
  await expect(aim).toContainText('Schülerbau');

  // The own mark leads until it is taken back.
  await page.keyboard.press('KeyM');
  const map = dialog(page, 'Karte');
  await expect(map).toBeVisible();
  await settled(page);
  await map.getByRole('button', { name: 'Route anzeigen: Sandkuhle' }).click();
  await page.keyboard.press('KeyM');
  const own = button(page, /^Sandkuhle.*Route beenden$/);
  await expect(own).toBeVisible();
  await expect(aim).toHaveText('0/3');
  await page.keyboard.press('KeyF');
  await expect(own).toBeHidden();
  await expect(aim).toContainText('Schülerbau');

  // Folded it still says where to go, and stays so.
  await task.getByRole('button', { name: 'Aufgabe einklappen' }).click();
  await expect(task).not.toContainText('Deine Schülerernennung');
  await expect(aim).toContainText('Schülerbau');
  await page.reload();
  await button(page, 'Fortsetzen').click();
  await task.getByRole('button', { name: 'Aufgabe ausklappen' }).click();
  await expect(task).toContainText('Deine Schülerernennung');
});

test('help names the keys and is there from the pause and the questbook', async ({ page }) => {
  await start(page, lessonAt('over'));
  await page.keyboard.press('Escape');
  await settled(page);
  await dialog(page, 'Pause').getByRole('button', { name: 'Hilfe' }).click();
  const help = dialog(page, 'Hilfe');
  await expect(help).toBeVisible();
  await settled(page);
  const acting = help.getByText('Stehst du nah genug an einer Katze');
  await expect(acting).toBeHidden();
  await help.getByText('Handeln und sprechen').click();
  await expect(acting).toContainText('drück E.');
  await help.getByText('Karte und Ziele').click();
  await expect(help.getByText('Mit M öffnest du die Karte.')).toBeVisible();
  // One topic at a time.
  await expect(acting).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(dialog(page, 'Pause')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('KeyJ');
  const book = dialog(page, 'Aufgaben');
  await expect(book).toContainText('Gerade hast du keine Aufgabe.');
  await settled(page);
  await book.getByRole('button', { name: 'Hilfe' }).click();
  await expect(help).toBeVisible();
  // Whoever comes back finds the button again.
  await settled(page);
  await help.getByRole('button', { name: 'Schließen' }).click();
  await expect(book.getByRole('button', { name: 'Hilfe' })).toBeFocused();
});

test('news of achievements can be turned off', async ({ page }) => {
  const state = lessonAt('home');
  state.chronicle.achievements = [];
  await start(page, state);
  await page.keyboard.press('Escape');
  await settled(page);
  await button(page, 'Einstellungen').click();
  await settled(page);
  await page.getByRole('checkbox', { name: 'Erfolge melden' }).click();
  await button(page, 'Zurück').click();
  await settled(page);
  await page.keyboard.press('Escape');
  await followArrow(page, taskOf(page).locator('.task-met'));
  await page.keyboard.press('KeyJ');
  await expect(dialog(page, 'Aufgaben')).toContainText('Wächter des Waldes');
  await page.keyboard.press('KeyJ');
  await settled(page);
  await expect(page.getByText('Erfolg: Wächter des Waldes')).toBeHidden();
});

test.describe('with touch', () => {
  test.use({ hasTouch: true, viewport: { width: 640, height: 360 } });

  test('a tap on the leader begins the talk, and later is an answer too', async ({ page }) => {
    const state = lessonAt('naming');
    await start(page, state);
    const pos = state.npcs['leader']?.pos;
    if (!pos) throw new Error('no leader');
    const spot = spotOf(page, state, pos, 0.4);
    await page.touchscreen.tap(spot.x, spot.y);
    const leader = dialog(page, 'Eschenstern');
    await expect(leader).toContainText('1/3');
    // Thumbs have no keys.
    await expect(leader.locator('kbd')).toHaveCount(0);
    await settled(page);
    await leader.getByRole('button', { name: 'Überspringen' }).tap();
    await expect(leader).toContainText('3/3');
    await settled(page);
    await leader.getByRole('button', { name: 'Gib mir noch einen Moment.' }).tap();
    await expect(leader).toBeHidden();
    await expect(taskOf(page)).toContainText('Geh zum Hochstein und sprich mit Eschenstern.');

    await settled(page);
    await button(page, 'Mit Eschenstern sprechen').tap();
    await settled(page);
    await leader.getByRole('button', { name: 'Überspringen' }).tap();
    await settled(page);
    await leader.getByRole('button', { name: 'Ich bin bereit.' }).tap();
    await expect(leader).toContainText('Schülerkatze');
    await settled(page);
    await leader.getByRole('button', { name: 'Überspringen' }).tap();
    const mentor = dialog(page, 'Birkenfeder');
    await expect(mentor).toContainText('3/3');
    await settled(page);
    await mentor.getByRole('button', { name: 'Weiter' }).tap();
    await expect(mentor).toBeHidden();
    await expect(taskOf(page)).toContainText('Sieh dir drei Orte im Lager an. 0/3');
  });

  test('a cat without a meal takes a portion, and the clan notices', async ({ page }) => {
    const state = lessonAt('over');
    state.player.prey = [caught(state, 'squirrel')];
    await start(page, state);
    await page.touchscreen.tap(30, 20);
    await button(page, 'Mit Birkenfeder sprechen').tap();
    const mentor = dialog(page, 'Birkenfeder');
    await settled(page);
    const share = mentor.getByRole('button', { name: 'Eine Portion geben' });
    await share.tap();
    await expect(mentor.getByRole('status')).toHaveText('Freundschaft mit Birkenfeder +4 · Ruf +1');
    await expect(share).toBeHidden();
    await expect(mentor.getByRole('button', { name: 'Weiter' })).toBeFocused();
  });
});

/** The first lesson while its places are open, at this minute of the first day. */
function homeAt(minute: number): GameState {
  const game = walkingGame(lessonAt('home'));
  game.wait(tickAt(1, minute) - game.now().tick);
  return game.now();
}
const withMark = (): GameState => {
  const state = lessonAt('home');
  state.world.target = { zone: 'camp', place: 'pile' };
  return state;
};
/** The last minute of a day. The way leads to an own mark. */
const markedNight = (): GameState => {
  const state = beforeDawn();
  state.world.discoveries = ['pile'];
  state.world.target = { zone: 'camp', place: 'pile' };
  return state;
};
/**
 * What the game says above the task, how it comes to that, which key it takes and whether the
 * note about saving stays, because the disk is full.
 */
const MESSAGES: readonly {
  says: string;
  make: () => GameState;
  key?: string;
  isFull?: boolean;
}[] = [
  {
    says: 'Erfolg: Wächter des Waldes',
    make: () => {
      const state = lessonAt('home');
      state.chronicle.achievements = [];
      return state;
    },
    key: 'KeyS',
  },
  { says: 'Die Jäger bringen', make: () => homeAt(538) },
  { says: 'Deine Ausbildung wartet auf dich.', make: () => homeAt(20 * 60) },
  { says: 'Frischbeutehaufen, 1', make: withMark },
  { says: 'Nächstes Ziel: Frischbeutehaufen.', make: withMark, key: 'KeyF' },
  { says: 'Nächstes Ziel: Birkenfeder.', make: () => lessonAt('report'), key: 'KeyF' },
  { says: 'Dafür musst du an keinen bestimmten Ort.', make: sliceGame, key: 'KeyF' },
  { says: 'Nicht gespeichert.', make: markedNight, isFull: true },
  { says: 'Tag 10 beginnt.', make: markedNight, isFull: true },
];

test.describe('on every screen', () => {
  test.use({ hasTouch: true });

  for (const [width, height] of SIZES) {
    test(`tasks, talks and help fit at ${String(width)}×${String(height)}`, async ({ page }) => {
      // Four scales with software rendering.
      test.setTimeout(240_000);
      await page.setViewportSize({ width, height });
      const check = async (where: string) => {
        expect(await misfits(page), where).toEqual([]);
        expect(await unreachable(page), where).toEqual([]);
      };
      const state = lessonAt('naming');
      const name = 'Schwarzwaldnebelpfote';
      Object.assign(state.player, {
        prefix: 'Schwarzwaldnebel',
        apprenticeName: name,
        currentName: name,
      });
      await importSave(page, await saveOf(state));
      await expect(page.getByText('Platz 1 wurde importiert.')).toBeVisible();

      for (const scale of SCALES) {
        const at = `at ${String(scale)} %`;
        await setScale(page, scale);
        await page.goto('./');
        await button(page, 'Fortsetzen').click();
        const task = taskOf(page);
        await expect(task).toContainText('Geh zum Hochstein und sprich mit Eschenstern.');
        // The first touch brings the touch controls and in portrait a hint, which may cover
        // the lowest line of the banner with the largest text.
        await page.touchscreen.tap(width / 4, 12);
        await expect(page.locator('.stick')).toBeVisible();
        if (height > width) await button(page, 'Trotzdem spielen').tap();
        for (const fold of ['einklappen', 'ausklappen']) {
          await check(`HUD ${at}`);
          expect(await overlaps(page), at).toEqual([]);
          await task.getByRole('button', { name: `Aufgabe ${fold}` }).tap();
        }

        await button(page, 'Mit Eschenstern sprechen').tap();
        const leader = dialog(page, 'Eschenstern');
        await expect(leader).toContainText('1/3');
        await check(`page ${at}`);
        // The room above belongs to the two cats.
        await expect(task).toBeHidden();
        await expect(page.locator('.vitals')).toBeVisible({
          visible: width >= 600 && height > 480,
        });
        const size = await leader
          .locator('.talk-words')
          .evaluate((words) => Number.parseFloat(getComputedStyle(words).fontSize));
        expect(size, at).toBeGreaterThanOrEqual(16);
        await settled(page);
        await leader.getByRole('button', { name: 'Überspringen' }).tap();
        await check(`question ${at}`);
        await settled(page);
        await leader.getByRole('button', { name: 'Ich bin bereit.' }).tap();
        await expect(leader).toContainText('Schülerkatze');
        await check(`name ${at}`);
        await page.keyboard.press('Escape');

        await task.getByRole('button', { name: /^Aufgaben öffnen/ }).tap();
        await expect(dialog(page, 'Aufgaben')).toBeVisible();
        await check(`questbook ${at}`);
        await settled(page);
        await dialog(page, 'Aufgaben').getByRole('button', { name: 'Hilfe' }).tap();
        const help = dialog(page, 'Hilfe');
        await check(`help ${at}`);
        await settled(page);
        await help.getByText('Handeln und sprechen').tap();
        await expect(help).toContainText('Tipp darauf oder auf die Pfote.');
        await check(`topic ${at}`);
      }
    });

    test(`the largest messages keep clear of the buttons at ${String(width)}×${String(height)}`, async ({
      page,
    }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width, height });
      for (const [index, { says, make, key, isFull }] of MESSAGES.entries()) {
        const state = make();
        await importSave(page, await saveOf(state));
        if (index > 0) {
          await expect(button(page, 'Ersetzen')).toBeVisible();
          await settled(page);
          await button(page, 'Ersetzen').click();
        }
        await expect(page.getByText('Platz 1 wurde importiert.')).toBeVisible();
        await setScale(page, 150);
        await page.goto('./');
        if (isFull) await fillDisk(page);
        await button(page, 'Fortsetzen').click();
        await expect(hudOf(page)).toBeFocused();
        await page.touchscreen.tap(width / 4, 12);
        if (height > width) await button(page, 'Trotzdem spielen').tap();
        if (key) {
          await expect(page.locator('.banner', { hasText: 'DonnerClan-Lager' })).toBeHidden();
          await page.keyboard.down(key);
        }
        await expect(page.locator('.hud-messages').getByText(says)).toBeVisible();
        if (key) await page.keyboard.up(key);
        expect(await overlaps(page), says).toEqual([]);
        expect(await misfits(page), says).toEqual([]);
        // In portrait there is not enough room for the own cat too, unless the task is folded.
        if (height > width) continue;
        const own = spotOf(page, state, state.player.pos, 0.4);
        const hidden = await page.evaluate(
          ({ x, y }) => document.elementFromPoint(x, y)?.closest('.task, .goal')?.className,
          own,
        );
        expect(hidden, says).toBeUndefined();
      }
    });
  }
});
