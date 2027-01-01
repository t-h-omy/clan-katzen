import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';
import type { TextKey } from '../../src/game/content/de.ts';
import { text } from '../../src/game/content/de.ts';
import { portionsOf } from '../../src/game/core/ledger.ts';
import type { Appearance, GameState } from '../../src/game/core/state.ts';
import { PRIORITY, questOf } from '../fixtures/day.ts';
import { sliceGame } from '../fixtures/game.ts';
import { lookText } from '../../src/ui/creator/look.ts';
import { walkingGame } from '../fixtures/walk.ts';
import {
  button,
  dialog,
  heading,
  openCreator,
  saveOf,
  settled,
  settledAwake,
  settledUnasked,
  stored,
  importSave,
} from './helpers.ts';
import type { Head } from './steering.ts';
import {
  byArrow,
  followArrow,
  hintOf,
  keysOn,
  metOf,
  pawOf,
  reach,
  savedGame,
  saveNow,
  taskOf,
  thumbOn,
} from './steering.ts';
import { test, thrownIn } from './test.ts';

/**
 * SLICE-01: the whole first day in one go, from an empty slot to the second morning, and back
 * again after a full reload. Keys, clicks and fingers do everything. The test chooses nothing
 * but the start value.
 */
const SEED = 41;
/** With one of those who eat first. */
const GUEST = new RegExp(
  `Mit (${PRIORITY.map((id) => text(`npc.${id}` as TextKey)).join('|')}) sprechen`,
);
type Deed = 'scent' | 'sneak' | 'jump';

/** How somebody plays. */
interface Hands {
  head: Head;
  /** Acts on what the button in the world offers. */
  use: (name: RegExp) => Promise<void>;
  act: (deed: Deed) => Promise<void>;
  /** Presses a button of a panel. */
  choose: (choice: Locator) => Promise<void>;
  /** Says that the paws would reach the mouse now. */
  quarry: Locator;
}
/** Goes on with Tab until this control has the focus. */
async function tabTo(page: Page, control: Locator) {
  await expect(control).toBeVisible();
  await settled(page);
  const isHere = () => control.evaluate((element) => element === document.activeElement);
  for (let left = 30; !(await isHere()); left -= 1) {
    if (left === 0) throw new Error(`no Tab leads to ${String(control)}`);
    await page.keyboard.press('Tab');
  }
}
/** Nothing but the keyboard. */
function keyboardOf(page: Page): Hands {
  const press = (code: string) => page.keyboard.press(code);
  return {
    head: keysOn(page),
    use: () => press('KeyE'),
    act: (deed) => press({ scent: 'KeyQ', sneak: 'KeyC', jump: 'Space' }[deed]),
    choose: async (choice) => {
      await tabTo(page, choice);
      await press('Enter');
    },
    quarry: button(page, /Maus anspringen/),
  };
}
/** Fingers for everything but the way. */
function fingersOf(page: Page, head: Head): Hands {
  const deeds = {
    scent: button(page, 'Wittern'),
    sneak: button(page, 'Schleichen'),
    jump: pawOf(page),
  };
  return {
    head,
    use: async (name) => {
      await settled(page);
      await button(page, name).tap();
    },
    act: async (deed) => {
      // Keys hide the buttons, and a tap on the values brings them back.
      if (!(await deeds[deed].isVisible())) {
        await page.touchscreen.tap(30, 20);
        await expect(deeds[deed]).toBeVisible();
        await settled(page);
      }
      await deeds[deed].tap();
    },
    choose: async (choice) => {
      await expect(choice).toBeVisible();
      await settled(page);
      await choice.tap();
    },
    quarry: page.locator('.cluster .act.lit').or(button(page, /Maus anspringen/)),
  };
}

const portions = (state: GameState) => portionsOf(state.freshKill);
const earned = ({ chronicle }: GameState) => chronicle.achievements.map(({ id }) => id);
/** There and back, until the banner says this. */
async function pace({ page, hands }: Day, ways: readonly [number, number], words: RegExp) {
  const next = [...ways];
  await expect(async () => {
    const [way = 0] = next.splice(0, 1);
    next.push(way);
    await hands.head(way);
    await page.waitForTimeout(800);
    await hands.head();
    expect(await taskOf(page).textContent()).toMatch(words);
  }).toPass({ timeout: 90_000, intervals: [0] });
}
/** Reads on until this can be seen. */
async function readOn({ hands }: Day, talk: Locator, words: string) {
  await hands.choose(talk.getByRole('button', { name: 'Weiter' }));
  await expect(talk.page().getByRole('dialog')).toContainText(words);
}

interface Day {
  page: Page;
  hands: Hands;
  /** The whole name. */
  name: string;
  /** Keeps a save with the results of the run. */
  keep: (when: string) => Promise<GameState>;
}
const note = (type: string, value: number) => {
  test.info().annotations.push({ type, description: String(value) });
};
/** Keeps a picture with the results, because nobody can ask the world what it shows. */
async function picture(page: Page, when: string) {
  const body = await page.screenshot();
  await test.info().attach(`${when}.png`, { body, contentType: 'image/png' });
}

async function firstLesson(day: Day) {
  const { page, hands, name } = day;
  const task = taskOf(page);
  await expect(task).toContainText('durchs Lager');
  // Eighty steps of the game, there and back.
  await pace(day, [4, 0], /✓ Laufen|Geh zum Hochstein/);
  await reach(page, /Mit Eschenstern sprechen/, hands.head);
  await hands.use(/Mit Eschenstern sprechen/);
  const leader = dialog(page, 'Eschenstern');
  await expect(leader).toContainText('1/3');
  await readOn(day, leader, '2/3');
  await readOn(day, leader, '3/3');
  await hands.choose(leader.getByRole('button', { name: 'Ich bin bereit.' }));
  await expect(leader.locator('.name-card')).toContainText(name);
  await picture(page, '1 naming');
  await readOn(day, leader, 'deine Mentorin');
  const mentor = dialog(page, 'Birkenfeder');
  await readOn(day, mentor, '3/3');
  await hands.choose(mentor.getByRole('button', { name: 'Weiter' }));
  await expect(mentor).toBeHidden();

  for (const [index, place] of ['Frischbeutehaufen', 'Heilerbau', 'Schülerbau'].entries()) {
    await followArrow(page, metOf(page, `✓ ${place} · ${String(index + 1)}/3`), hands.head);
  }
  await reach(page, /Mit Birkenfeder sprechen/, hands.head);
  await hands.use(/Mit Birkenfeder sprechen/);
  await expect(mentor).toContainText(`Gut gemacht, ${name}.`);
  await readOn(day, mentor, '2/2');
  await readOn(day, mentor, 'Deine Schülerernennung');
  const done = dialog(page, 'Aufgabe erledigt');
  await expect(done).toContainText('Gespeichert');
  await hands.choose(done.getByRole('button', { name: 'Weiter' }));

  const saved = await day.keep('1 first lesson');
  expect(questOf(saved, 'T01').status).toBe('completed');
  expect(saved.tutorial.stage).toBe('T02');
  expect(saved.player).toMatchObject({ rank: 'apprentice', skills: { hunt: { xp: 0 } } });
  expect(earned(saved)).toEqual(['A05']);
}

/** Three misses, the help of the mentor, which nobody has to take, and a real catch. */
async function firstHunt(day: Day) {
  const { page, hands } = day;
  const task = taskOf(page);
  await expect(task).toContainText('Folge Birkenfeder in die Sandkuhle.');
  await followArrow(page, hintOf(page, 'und folge dem Pfeil zur Maus.'), hands.head);
  await expect(page.locator('span.wind')).toContainText('Der Wind weht nach');
  // The mouse is still too far away for the nose, which goes on while the cat walks.
  await hands.act('scent');
  await followArrow(page, metOf(page, '✓ Wittern'), hands.head);
  await expect(page.locator('.scents')).toContainText('Beute');
  await picture(page, '2 scent');
  await hands.act('sneak');
  await pace(day, [6, 2], /✓ Schleichen|und spring|auf die Pfote/);

  const mentor = dialog(page, 'Birkenfeder');
  await expect(async () => {
    // On a slow machine she comes later than the jump, and then nobody can walk any more.
    if (await mentor.isVisible()) return;
    // Away from the mouse, which comes from the west.
    await hands.head(2);
    await page.waitForTimeout(200);
    await hands.head();
    await hands.act('jump');
    await page.waitForTimeout(800);
    expect(await mentor.isVisible()).toBe(true);
  }).toPass({ timeout: 90_000, intervals: [0] });
  await expect(mentor).toContainText('Dreimal daneben, das kennt jede Katze.');
  await expect(mentor.getByRole('checkbox', { name: 'Jagd-Hilfe' })).not.toBeChecked();
  const goOn = async () => {
    await settledUnasked(page);
    await hands.choose(mentor.getByRole('button', { name: 'Weiter' }));
    await expect(mentor).toBeHidden();
  };
  await goOn();

  const { steer, stop } = byArrow(page, hands.head);
  const sinceMs = Date.now();
  let jumps = 0;
  await expect(async () => {
    // After three more misses the mentor comes again.
    if (await mentor.isVisible()) {
      await stop();
      await goOn();
    }
    await steer();
    if (await hands.quarry.isVisible()) {
      await stop();
      await hands.act('jump');
      jumps += 1;
      await page.waitForTimeout(700);
    }
    expect(await task.textContent()).toContain('Berichte Birkenfeder von deiner Jagd.');
  }).toPass({ timeout: 180_000, intervals: [40] });
  note('seconds to the first catch', Math.round((Date.now() - sinceMs) / 1000));
  note('jumps to the first catch', jumps);
  await stop();
  await picture(page, '3 first catch');

  await expect.poll(async () => (await savedGame(page)).player.prey.length).toBe(1);
  const saved = await day.keep('2 first catch');
  expect(saved.player.prey).toMatchObject([
    { kind: 'mouse', remainingPortions: 1, source: 'player', actorId: 'player' },
  ]);
  // Five for a catch and three for the first one of its kind.
  expect(saved.player.skills.hunt).toMatchObject({ xp: 8, earnedToday: 8 });
  expect(saved.tutorial.misses).toBeGreaterThanOrEqual(3);
  expect(saved.settings).toMatchObject({ difficulty: 'normal', huntAssist: false });
  expect(earned(saved)).toEqual(['A05', 'A01']);
  return saved;
}
async function huntReport(day: Day) {
  const { page, hands, name } = day;
  await reach(page, /Mit Birkenfeder sprechen/, hands.head);
  await hands.use(/Mit Birkenfeder sprechen/);
  const mentor = dialog(page, 'Birkenfeder');
  await expect(mentor).toContainText(`Deine erste Beute, ${name}.`);
  await readOn(day, mentor, '2/3');
  await readOn(day, mentor, '3/3');
  await readOn(day, mentor, 'Die erste Jagd');
  const done = dialog(page, 'Aufgabe erledigt');
  await expect(done).toContainText('Gespeichert');
  await hands.choose(done.getByRole('button', { name: 'Weiter' }));
}

/** The prey for the clan, a meal for somebody else, the own one, a talk and the night. */
async function firstEvening(day: Day) {
  const { page, hands, name } = day;
  const task = taskOf(page);
  await expect(task).toContainText('Geh mit Birkenfeder zurück ins Lager.');
  await followArrow(page, hintOf(page, 'Leg deine Beute auf den Haufen.'), hands.head);
  await reach(page, /Beute abgeben/, hands.head);
  await hands.use(/Beute abgeben/);
  const pile = dialog(page, 'Frischbeutehaufen');
  const stock = pile.locator('.stock');
  const before = Number.parseInt(await stock.innerText());
  await hands.choose(pile.getByRole('button', { name: 'Alles ablegen' }));
  await expect(pile.getByRole('status')).toHaveText('1 Portion abgegeben.');
  await expect(stock).toContainText(`${String(before + 1)} Portionen`);
  await picture(page, '4 pile');
  await hands.choose(pile.getByRole('button', { name: 'Schließen' }));
  await expect(page.getByRole('main', { name, exact: true })).toContainText('Beute 0/4');

  await reach(page, GUEST, hands.head);
  await hands.use(GUEST);
  const offer = button(page, /Etwas vom Haufen anbieten$/);
  await hands.choose(offer);
  await expect(offer).toBeHidden();
  await hands.choose(page.getByRole('dialog').getByRole('button', { name: 'Weiter' }));
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await expect(task).toContainText('Friss jetzt selbst eine Portion.');
  await reach(page, /Frischbeutehaufen ansehen/, hands.head);
  await hands.use(/Frischbeutehaufen ansehen/);
  await hands.choose(pile.getByRole('button', { name: 'Fressen (1 Portion)' }));
  const question = dialog(page, 'Trotzdem fressen?');
  const eaten = pile.getByText('Du hast 1 Portion gefressen.');
  await expect(question.or(eaten)).toBeVisible();
  if (await question.isVisible()) {
    await hands.choose(question.getByRole('button', { name: 'Fressen' }));
  }
  await expect(eaten).toBeVisible();
  await hands.choose(pile.getByRole('button', { name: 'Schließen' }));

  await expect(task).toContainText('Erzähl Birkenfeder von deinem Tag.');
  await reach(page, /Mit Birkenfeder sprechen/, hands.head);
  await hands.use(/Mit Birkenfeder sprechen/);
  const mentor = dialog(page, 'Birkenfeder');
  await expect(mentor).toContainText(`Du hast gejagt und geteilt, ${name}.`);
  await hands.choose(mentor.getByRole('button', { name: 'Weiter' }));
  await expect(task).toContainText('Schlaf im Schülerbau bis zum Morgen.');
  await reach(page, /Schülerbau ansehen/, hands.head);
  await hands.use(/Schülerbau ansehen/);
  const den = dialog(page, 'Schülerbau');
  await hands.choose(den.getByRole('button', { name: 'Bis zum Abend warten' }));
  const evening = dialog(page, 'Es ist Abend');
  await expect(evening).toBeVisible();
  await settledAwake(page);
  await picture(page, '5 evening');
  await hands.choose(evening.getByRole('button', { name: 'Weiter' }));
  await hands.choose(den.getByRole('button', { name: 'Bis zum Morgen schlafen' }));
  const morning = dialog(page, 'Ausgeschlafen');
  await expect(morning).toContainText('Tag 2, 06:00 Uhr');
  await expect(morning).toContainText('Der Morgen ist gespeichert.');
  await expect(morning).toContainText('✓ Lektion geschafft: Für den Clan');
  await settledAwake(page);
  await picture(page, '6 second morning');

  const saved = await day.keep('3 second morning');
  expect(saved).toMatchObject({ day: 2, minuteOfDay: 360, season: 'newleaf' });
  expect(['T01', 'T02', 'T03'].map((id) => questOf(saved, id).status)).toEqual(
    Array.from({ length: 3 }, () => 'completed'),
  );
  expect(questOf(saved, 'T04')).toMatchObject({ status: 'available', stepIndex: 0 });
  expect(saved.tutorial.stage).toBe('T04');
  expect(saved.player).toMatchObject({ currentName: name, prey: [], rank: 'apprentice' });
  expect(saved.player.skills.hunt.xp).toBe(8);
  expect(earned(saved)).toEqual(['A05', 'A01']);
  // What came and went is booked, and nothing else has changed the pile.
  const [report] = saved.chronicle.reports;
  if (!report) throw new Error('no report');
  // With all three hunters out: 20 + 17 + 1 - 16 - 1.
  expect(report).toMatchObject({
    day: 1,
    opening: 20,
    incoming: { npc: 17, player: 1 },
    eaten: { clan: 16, player: 1 },
    spoiled: { pile: 0 },
    closing: 21,
  });
  expect(portions(saved)).toBe(21);
}

/** To the title, a full reload and on: exactly the same game. */
async function nextMorning({ page, hands, name }: Day) {
  const disk = await stored(page);
  const saved = await savedGame(page);
  const morning = dialog(page, 'Ausgeschlafen');
  await hands.choose(morning.getByRole('button', { name: 'Neuen Tag beginnen' }));
  await hands.choose(button(page, 'Pause'));
  await hands.choose(dialog(page, 'Pause').getByRole('button', { name: 'Hauptmenü' }));
  // A few moments of the new day have passed, and the game asks before it drops them.
  const question = dialog(page, 'Ohne Speichern beenden?');
  await hands.choose(question.getByRole('button', { name: 'Beenden' }));
  await expect(heading(page, 'Clan-Katzen')).toBeVisible();
  await page.reload();
  await expect(heading(page, 'Clan-Katzen')).toBeVisible();
  expect(await stored(page)).toBe(disk);
  await hands.choose(button(page, 'Fortsetzen'));
  await expect(page.getByRole('main', { name, exact: true })).toContainText(/Tag 2.*06:0[2-9]/);
  await hands.choose(button(page, 'Pause'));
  // The story ends here for now, and the next lesson says so. Reading that changes nothing.
  await hands.choose(dialog(page, 'Pause').getByRole('button', { name: 'Aufgaben' }));
  const book = dialog(page, 'Aufgaben');
  await expect(book).toContainText('Das Kriegergesetz');
  await expect(book).toContainText('Diese Lektion gibt es in dieser Version noch nicht.');
  await hands.choose(book.getByRole('button', { name: 'Schließen' }));
  expect(await stored(page)).toBe(disk);
  // Nobody has done anything yet, so the game without a screen comes to the same state.
  const running = await saveNow(page, hands.choose);
  const again = walkingGame(saved);
  while (again.now().world.activeStep < running.world.activeStep) again.step();
  const { checkpoint, ...rest } = again.now();
  expect(running).toEqual({ ...rest, checkpoint: { ...checkpoint, reasons: ['manual'] } });
  expect(running.world.activeStep).toBeGreaterThan(saved.world.activeStep);
}

async function wholeDay(day: Day) {
  await firstLesson(day);
  const caught = await firstHunt(day);
  await huntReport(day);
  await firstEvening(day);
  await nextMorning(day);
  return caught;
}
/** The day of a cat that has just been saved for the first time. */
async function dayOf(page: Page, hands: Hands, name: string): Promise<Day> {
  const day: Day = {
    page,
    hands,
    name,
    keep: async (when) => {
      const state = await savedGame(page);
      const body = JSON.stringify(state, null, 1);
      await test.info().attach(`${when}.json`, { body, contentType: 'application/json' });
      return state;
    },
  };
  await expect(page.getByRole('main', { name, exact: true })).toBeVisible();
  await day.keep('0 new game');
  return day;
}
/** The fixture of the other tests with another cat. Only the aid for the aim is on at first. */
function gameOf(prefix: string, look: Partial<Appearance>): GameState {
  const state = sliceGame();
  const name = `${prefix}pfote`;
  state.settings.aimAssist = true;
  Object.assign(state.player, { prefix, apprenticeName: name, currentName: name });
  Object.assign(state.player.appearance, look);
  return state;
}

test.use({
  // A press that finds nothing must not use up the time of the whole day.
  actionTimeout: 30_000,
  // Pictures of every frame of a whole day take a gigabyte.
  trace: { mode: process.env['CI'] ? 'off' : 'retain-on-failure', screenshots: false },
});
test.beforeEach(async ({ page }) => {
  test.setTimeout(600_000);
  await page.addInitScript((seed) => {
    const real = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = ((words: Uint32Array<ArrayBuffer>) =>
      words instanceof Uint32Array && words.length === 1
        ? words.fill(seed)
        : real(words)) as typeof crypto.getRandomValues;
  }, SEED);
});

test('the first day is played with nothing but the keyboard', async ({ page, browser }) => {
  const hands = keyboardOf(page);
  await page.goto('./');
  await expect(button(page, 'Neues Spiel')).toBeEnabled();
  await hands.choose(button(page, 'Neues Spiel'));
  await hands.choose(button(page, 'Hier beginnen, Platz 1'));
  await expect(heading(page, 'Deine Katze')).toBeVisible();
  await tabTo(page, page.getByRole('tab', { name: 'Fell' }));
  await page.keyboard.press('End');
  await expect(page.getByRole('tab', { name: 'Name' })).toBeFocused();
  await tabTo(page, page.getByLabel('Vorsilbe'));
  await page.keyboard.type(' Mond pfote ');
  await expect(page.getByText('Du heißt Mondpfote')).toBeVisible();
  await hands.choose(button(page, 'Weiter'));
  await expect(heading(page, 'Schwierigkeit')).toBeVisible();
  // No help at all.
  const aim = page.getByRole('checkbox', { name: 'Zielhilfe' });
  await tabTo(page, aim);
  await page.keyboard.press('Space');
  await expect(aim).not.toBeChecked();
  await hands.choose(button(page, 'Weiter'));
  await expect(heading(page, 'Übersicht')).toBeVisible();
  await hands.choose(button(page, 'Ausbildung beginnen'));
  const day = await dayOf(page, hands, 'Mondpfote');
  expect(await savedGame(page)).toEqual(sliceGame());
  const caught = await wholeDay(day);

  // From the checkpoint of the catch once more: it gives nothing twice. Two games side by side
  // would be too much for a machine without a graphics card.
  await page.goto('about:blank');
  const other = await browser.newPage();
  const thrown = thrownIn(other.context());
  await importSave(other, await saveOf(caught));
  await button(other, 'Laden, Platz 1').click();
  await expect(other.getByRole('main', { name: 'Mondpfote', exact: true })).toBeFocused();
  await expect(taskOf(other)).toContainText('Berichte Birkenfeder von deiner Jagd.');
  await expect(other.getByText(/^Erfolg:|gefangen/)).toHaveCount(0);
  const again = { ...day, page: other, hands: keyboardOf(other) };
  await huntReport(again);
  await expect(taskOf(other)).toContainText('Geh mit Birkenfeder zurück ins Lager.');
  const reported = await savedGame(other);
  expect(questOf(reported, 'T02').status).toBe('completed');
  expect(reported.player.skills.hunt).toEqual(caught.player.skills.hunt);
  expect(reported.player.prey).toEqual(caught.player.prey);
  expect(earned(reported)).toEqual(['A05', 'A01']);
  expect(thrown).toEqual([]);
  await other.close();
});

test.describe('with touch', () => {
  /** Another coat, two colors of eyes, long fur and no word for the gender. */
  const LOOK = {
    baseColor: 'black',
    pattern: 'patched',
    patternColor: 'white',
    leftEye: 'amber',
    rightEye: 'blue',
    furLength: 'long',
  } as const;
  /** Makes this cat with a finger. */
  async function createWith(page: Page, hands: Hands, prefix: string) {
    await openCreator(page);
    const pick = async (group: keyof typeof LOOK) => {
      const name = text(`look.${group}`);
      const option = page
        .getByRole('group', { name, exact: true })
        .getByRole('radio', { name: lookText(group, LOOK[group]), exact: true });
      // No finger is as quick as two taps in a row. They would count as one double tap.
      await settled(page);
      await option.tap();
      await expect(option).toBeChecked();
    };
    for (const group of ['baseColor', 'pattern', 'patternColor', 'furLength'] as const) {
      await pick(group);
    }
    await settled(page);
    await page.getByRole('tab', { name: 'Gesicht' }).tap();
    for (const group of ['leftEye', 'rightEye'] as const) await pick(group);
    await settled(page);
    await page.getByRole('tab', { name: 'Name' }).tap();
    await page.getByLabel('Vorsilbe').fill(prefix);
    await expect(page.getByRole('radio', { name: 'Neutral' })).toBeChecked();
    await hands.choose(button(page, 'Weiter'));
    await expect(heading(page, 'Schwierigkeit')).toBeVisible();
    await hands.choose(button(page, 'Weiter'));
    await expect(heading(page, 'Übersicht')).toBeVisible();
    await hands.choose(button(page, 'Ausbildung beginnen'));
    const day = await dayOf(page, hands, `${prefix}pfote`);
    expect(await savedGame(page)).toEqual(gameOf(prefix, LOOK));
    return day;
  }

  test.describe('on a small tablet with a keyboard', () => {
    test.use({
      hasTouch: true,
      viewport: { width: 800, height: 600 },
      contextOptions: { reducedMotion: 'reduce' },
    });

    test('keys and fingers play the first day, mute, still and with large words', async ({
      page,
    }) => {
      const hands = fingersOf(page, keysOn(page));
      await page.goto('./');
      await button(page, 'Einstellungen').tap();
      await settled(page);
      await page.getByRole('radio', { name: '150 %' }).tap();
      await settled(page);
      const mute = page.getByRole('checkbox', { name: 'Stumm' });
      await mute.tap();
      await expect(mute).toBeChecked();
      await hands.choose(button(page, 'Zurück'));
      await wholeDay(await createWith(page, hands, 'Farn'));
    });
  });

  test.describe('on a phone', () => {
    test.use({ hasTouch: true, viewport: { width: 360, height: 640 } });

    test('two thumbs are enough for the first day', async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'Only Chromium offers a finger that stays.');
      const hands = fingersOf(page, await thumbOn(page));
      await wholeDay(await createWith(page, hands, 'Nebel'));
    });
  });
});
