import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { atDen } from '../fixtures/den.ts';
import {
  button,
  createCat,
  expectGame,
  fillDisk,
  fits,
  goBack,
  heading,
  holdStorage,
  importSave,
  misfits,
  openCreator,
  openQuick,
  saveOf,
  SCALES,
  setScale,
  settled,
  SIZES,
  stored,
  toReview,
} from './helpers.ts';
import { atOnce, boxOf, middle, pictured, taskOf } from './steering.ts';
import { test } from './test.ts';

async function leaveWithoutSaving(page: Page) {
  // Once the ball of moss has rolled there is always unsaved progress to confirm.
  await page.keyboard.down('ArrowRight');
  await expect(taskOf(page).locator('.step.done')).not.toHaveCount(0);
  await page.keyboard.up('ArrowRight');
  await button(page, 'Pause').click();
  const pause = page.getByRole('dialog', { name: 'Pause', exact: true });
  await expect(pause).toBeVisible();
  await settled(page);
  await pause.getByRole('button', { name: 'Hauptmenü' }).click();
  const confirm = page.getByRole('dialog', { name: 'Ohne Speichern beenden?' });
  await expect(confirm).toBeVisible();
  await settled(page);
  await confirm.getByRole('button', { name: 'Beenden', exact: true }).click();
  await expect(heading(page, 'Clan-Katzen')).toBeVisible();
}
const nameOf = (page: Page) => page.getByLabel('Name', { exact: true });
/** A radio lies below its picture. */
const option = (page: Page, group: string, name: string) =>
  page.getByRole('group', { name: group }).getByRole('radio', { name, exact: true });

test('two presses lead into the first game', async ({ page }) => {
  await page.goto('./');
  const entries = page.getByRole('navigation', { name: 'Hauptmenü' }).getByRole('button');
  await expect(entries.first()).toHaveText('Neues Spiel');
  await expect(entries.first()).toBeEnabled();
  await expect(button(page, 'Fortsetzen')).toBeDisabled();
  await entries.first().click();
  await expect(heading(page, 'Deine Katze')).toBeFocused();
  const prefix = await nameOf(page).inputValue();
  expect(prefix).not.toBe('');
  await settled(page);
  await button(page, 'Los geht’s!').click();
  await expectGame(page, `${prefix}pfote`);
  await page.reload();
  await expect(page.getByText(`${prefix}pfote, Tag 1`)).toBeVisible();
  // From now on going on comes first.
  await expect(entries.first()).toHaveText('Fortsetzen');
});

test('the short way changes look and name, and keeps the cat for the next time', async ({
  page,
}) => {
  await openQuick(page);
  const cat = page.getByRole('img', { name: /^Vorschau deiner Katze/ });
  await option(page, 'Muster', 'Getigert').check({ force: true });
  // White stripes on white fur would be gone. Another color takes their place.
  await option(page, 'Fell', 'Weiß').check({ force: true });
  await option(page, 'Augen', 'Blau').check({ force: true });
  await expect(cat).toHaveAccessibleName('Vorschau deiner Katze: Weiß, Getigert');
  await nameOf(page).fill('mondPFOTE');
  await nameOf(page).press('Enter');
  await expect(nameOf(page)).toHaveValue('Mond');
  await expect(button(page, 'Los geht’s!')).toBeFocused();
  // The press that ends the name does not begin the game as well.
  await settled(page);
  await expect(heading(page, 'Deine Katze')).toBeVisible();
  await button(page, 'Zurück').click();
  await expect(heading(page, 'Clan-Katzen')).toBeVisible();
  await settled(page);
  await button(page, 'Neues Spiel').click();
  await expect(nameOf(page)).toHaveValue('Mond');
  await expect(cat).toHaveAccessibleName('Vorschau deiner Katze: Weiß, Getigert');
  await settled(page);
  await button(page, 'Mehr einstellen').click();
  await expect(option(page, 'Musterfarbe', 'Schwarz')).toBeChecked();
  await page.getByRole('tab', { name: 'Gesicht' }).click();
  await expect(option(page, 'Linkes Auge', 'Blau')).toBeChecked();
  await expect(option(page, 'Rechtes Auge', 'Blau')).toBeChecked();
  await settled(page);
  await button(page, 'Zurück').click();
  await settled(page);
  await button(page, 'Los geht’s!').click();
  await expectGame(page, 'Mondpfote');
});

test('on the short way a name is refused at once, and a dice helps', async ({ page }) => {
  await openQuick(page);
  const before = await stored(page);
  const offered = await nameOf(page).inputValue();
  await button(page, 'Name würfeln').click();
  await expect(nameOf(page)).not.toHaveValue(offered);
  for (const [bad, reason] of [
    ['', 'Der Name braucht 2 bis 16 Buchstaben.'],
    ['Hasel', 'So heißt schon eine Katze im Wald.'],
  ] as const) {
    await nameOf(page).fill(bad);
    await settled(page);
    await button(page, 'Los geht’s!').click();
    await expect(nameOf(page)).toBeFocused();
    await expect(page.getByText(reason)).toBeVisible();
  }
  expect(await stored(page)).toBe(before);
});

test('a new game takes the first free place and asks only if there is none', async ({ page }) => {
  const save = await saveOf(atDen(3, 600));
  await importSave(page, save, 1);
  await importSave(page, save, 3);
  await openQuick(page);
  await nameOf(page).fill('Mond');
  await settled(page);
  await button(page, 'Los geht’s!').click();
  await expectGame(page, 'Mondpfote');
  await page.reload();
  await settled(page);
  await button(page, 'Spielstände').click();
  await expect(page.getByRole('listitem').nth(1)).toContainText('Mondpfote');
  await settled(page);
  await button(page, 'Zurück').click();
  await settled(page);
  await button(page, 'Neues Spiel').click();
  await expect(heading(page, 'Wähle einen Platz')).toBeVisible();
  await settled(page);
  await button(page, 'Ersetzen, Platz 3').click();
  await settled(page);
  await expect(page.getByRole('dialog')).toContainText('wenn du das neue Spiel startest');
  await page.getByRole('dialog').getByRole('button', { name: 'Ersetzen' }).click();
  await expect(page.getByText('Ersetzt den bisherigen Spielstand auf Platz 3.')).toBeVisible();
  const { width, height } = page.viewportSize() ?? { width: 1280, height: 720 };
  for (const size of SIZES) {
    await page.setViewportSize({ width: size[0], height: size[1] });
    await fits(page, `the cat that replaces one at ${size.join('×')}`);
  }
  await page.setViewportSize({ width, height });
  await nameOf(page).fill('Nebel');
  // A full disk changes nothing, and the draft waits for the next try.
  const before = await stored(page);
  await fillDisk(page);
  await settled(page);
  await button(page, 'Los geht’s!').click();
  await expect(page.getByRole('alert')).toContainText('Der Speicher ist voll');
  await expect(nameOf(page)).toHaveValue('Nebel');
  expect(await stored(page)).toBe(before);
  await page.evaluate(() => {
    (window as unknown as { full: boolean }).full = false;
  });
  await settled(page);
  await button(page, 'Erneut versuchen').click();
  await expectGame(page, 'Nebelpfote');
});

test('whoever goes back while a new game is saved finds it in the menu', async ({ page }) => {
  await openQuick(page);
  await nameOf(page).fill('Mond');
  const letGo = await holdStorage(page);
  await settled(page);
  await button(page, 'Los geht’s!').click();
  await settled(page);
  await goBack(page);
  await expect(heading(page, 'Clan-Katzen')).toBeVisible();
  await letGo();
  const more = button(page, 'Fortsetzen');
  await expect(more).toBeEnabled();
  await page.waitForTimeout(1000);
  await expect(more).toBeVisible();
  await more.click();
  await expectGame(page, 'Mondpfote');
});

test('a new cat is saved once, survives a reload and can be continued', async ({ page }) => {
  await createCat(page, 'Mond');
  await page.reload();
  await expect(page.getByText('Mondpfote, Tag 1')).toBeVisible();
  await button(page, 'Fortsetzen').click();
  await expectGame(page, 'Mondpfote');
});

test('only a valid name leads on and nothing is written before the end', async ({ page }) => {
  await openCreator(page);
  const before = await stored(page);
  await page.getByRole('tab', { name: 'Name' }).click();
  const name = page.getByLabel('Vorsilbe');
  for (const bad of ['', 'M', 'Mond1', '<b>x', 'A'.repeat(17), 'Mondpfotepfote', 'Hasel']) {
    await name.fill(bad);
    await button(page, 'Weiter').click();
    await expect(name).toBeFocused();
    await expect(name).toHaveAttribute('aria-invalid', 'true');
  }
  await name.fill('a\u0308hre');
  await expect(page.getByText('Du heißt Ährepfote')).toBeVisible();
  // The check mark of a phone puts its keyboard away.
  await name.press('Enter');
  await expect(name).not.toBeFocused();
  await expect(page.getByText('Du heißt Ährepfote')).toBeVisible();
  expect(await stored(page)).toBe(before);
});

test('rolling keeps look and name apart, reset restores the look', async ({ page }) => {
  await openCreator(page);
  await page.getByRole('tab', { name: 'Name' }).click();
  await button(page, 'Name würfeln').click();
  const name = await page.getByLabel('Vorsilbe').inputValue();
  expect(name).not.toBe('');
  await page.getByRole('tab', { name: 'Körper' }).click();
  await button(page, 'Katze würfeln').click();
  await button(page, 'Aussehen zurücksetzen').click();
  await page.getByRole('tab', { name: 'Fell' }).click();
  await expect(page.getByRole('radio', { name: 'Einfarbig' })).toBeChecked();
  await expect(
    page.getByRole('group', { name: 'Musterfarbe' }).getByRole('radio').first(),
  ).toBeDisabled();
  await page.getByRole('tab', { name: 'Name' }).click();
  await expect(page.getByLabel('Vorsilbe')).toHaveValue(name);
});

for (const [motion, moves] of [
  ['no-preference', true],
  ['reduce', false],
] as const) {
  test.describe(`with this wish for motion: ${motion}`, () => {
    test.use({ contextOptions: { reducedMotion: motion } });

    test(`the cat in the editor ${moves ? 'moves' : 'holds still'}`, async ({ page }) => {
      await openCreator(page);
      // Before that nothing could move.
      await pictured(page);
      const pictures = await page
        .locator('.stage-floor canvas.cat')
        .evaluate(async (canvas: HTMLCanvasElement) => {
          const seen = new Set<string>();
          const end = performance.now() + 1500;
          for (let count = 0; count < 30 || performance.now() < end; count += 1) {
            seen.add(canvas.toDataURL());
            await new Promise(requestAnimationFrame);
          }
          return seen.size;
        });
      if (moves) expect(pictures).toBeGreaterThan(1);
      else expect(pictures).toBe(1);
    });
  });
}

test('a double click leads on or back by one step only', async ({ page }) => {
  await openCreator(page);
  await page.getByRole('tab', { name: 'Name' }).click();
  await page.getByLabel('Vorsilbe').fill('Mond');
  await page.getByRole('tab', { name: 'Fell' }).click();
  const before = await stored(page);
  for (const [name, steps] of [
    ['Weiter', ['Name und Anrede', 'Schwierigkeit', 'Übersicht']],
    ['Zurück', ['Schwierigkeit', 'Name und Anrede', 'Deine Katze']],
  ] as const) {
    for (const step of steps) {
      await settled(page);
      const { x, y } = await middle(button(page, name));
      await atOnce(page, async () => {
        await page.mouse.click(x, y);
        await expect(heading(page, step)).toBeVisible();
        await page.mouse.click(x, y);
      });
      await settled(page);
      await expect(heading(page, step)).toBeVisible();
    }
  }
  expect(await stored(page)).toBe(before);
});

test('back keeps the draft and cancel asks before it is lost', async ({ page }) => {
  await openCreator(page);
  // No dice gives this name. One that has been offered would not be a change.
  await toReview(page, 'Ähren');
  await button(page, 'Zurück').click();
  await settled(page);
  await button(page, 'Zurück').click();
  await expect(page.getByLabel('Vorsilbe')).toHaveValue('Ähren');
  await settled(page);
  await button(page, 'Abbrechen').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(button(page, 'Abbrechen')).toBeFocused();
  await button(page, 'Abbrechen').click();
  await settled(page);
  await button(page, 'Verwerfen').click();
  await expect(button(page, 'Neues Spiel')).toBeFocused();
});

test('a full disk keeps the draft and the old save, retry works', async ({ page }) => {
  await createCat(page, 'Mond');
  await leaveWithoutSaving(page);
  await openCreator(page);
  await toReview(page, 'Nebel');
  const before = await stored(page);
  await fillDisk(page);
  await button(page, 'Ausbildung beginnen').click();
  await expect(page.getByRole('alert')).toContainText('Der Speicher ist voll');
  await expect(heading(page, 'Übersicht')).toBeVisible();
  expect(await stored(page)).toBe(before);
  await page.evaluate(() => {
    (window as unknown as { full: boolean }).full = false;
  });
  await button(page, 'Erneut versuchen').click();
  await expectGame(page, 'Nebelpfote');
});

test('the whole way works with the keyboard alone', async ({ page, browserName }) => {
  // Safari skips buttons with Tab unless the system setting is on.
  test.skip(browserName === 'webkit');
  const reach = async (name: string) => {
    const goal = button(page, name);
    for (let presses = 0; presses < 80; presses += 1) {
      if (await goal.evaluate((element) => element === document.activeElement)) return;
      await page.keyboard.press('Tab');
    }
    throw new Error(`${name} is out of reach`);
  };
  await page.goto('./');
  await expect(button(page, 'Neues Spiel')).toBeEnabled();
  await reach('Neues Spiel');
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Deine Katze')).toBeFocused();
  await reach('Mehr einstellen');
  await page.keyboard.press('Enter');
  const tab = page.getByRole('tab', { name: 'Fell' });
  for (let presses = 0; presses < 20; presses += 1) {
    if (await tab.evaluate((element) => element === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  await page.keyboard.press('End');
  await expect(page.getByRole('tab', { name: 'Name' })).toBeFocused();
  // The tab has the focus at once, its panel follows with the address a moment later.
  const prefix = page.getByLabel('Vorsilbe');
  await expect(prefix).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(prefix).toBeFocused();
  await page.keyboard.type('Mond');
  await reach('Weiter');
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Schwierigkeit')).toBeFocused();
  await reach('Weiter');
  await page.keyboard.press('Enter');
  await reach('Ausbildung beginnen');
  await page.keyboard.press('Enter');
  await expectGame(page, 'Mondpfote');
});

test('what has the focus never hides behind the picture of the cat', async ({
  page,
  browserName,
}) => {
  // Safari skips buttons with Tab unless the system setting is on.
  test.skip(browserName === 'webkit');
  await openCreator(page);
  await settled(page);
  const hidden: string[] = [];
  const reached = new Set<string>();
  const press = async (key: string, where: string) => {
    await page.keyboard.press(key);
    const { name, share } = await page.evaluate(() => {
      const focused = document.activeElement;
      const cat = document.querySelector('.creator .stage-floor');
      // In Firefox the box that scrolls has the focus now and then, with the cat inside it.
      if (!focused || !cat || focused.contains(cat)) return { name: '', share: 0 };
      const part = focused.closest('.option') ?? focused;
      const [box, above] = [part.getBoundingClientRect(), cat.getBoundingClientRect()];
      const across = Math.min(box.right, above.right) - Math.max(box.left, above.left);
      const down = Math.min(box.bottom, above.bottom) - Math.max(box.top, above.top);
      return {
        // A chosen one has a mark.
        name: part.textContent.replace('✓', ''),
        share: across > 0 && down > 0 ? down / box.height : 0,
      };
    });
    reached.add(name);
    if (share > 0) hidden.push(`${name} by ${share.toFixed(2)}, ${where}, ${key}`);
  };
  for (const [width, height] of [
    [360, 640],
    [640, 360],
    [800, 600],
    [915, 412],
    [1000, 360],
    [1366, 600],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const scale of [100, 150]) {
      await page.evaluate((share) => {
        document.documentElement.style.setProperty('--scale', String(share));
      }, scale / 100);
      const where = `${String(width)}×${String(height)} at ${String(scale)} %`;
      for (const key of ['Tab', 'Shift+Tab']) {
        for (let presses = 0; presses < 14; presses += 1) await press(key, where);
      }
      // Wherever somebody has scrolled to before the first press.
      for (let top = 40; top <= 130; top += 10) {
        await page.evaluate((y) => {
          const box = document.querySelector<HTMLElement>('.creator .content');
          box?.focus({ preventScroll: true });
          box?.scrollTo(0, y);
        }, top);
        await press('Tab', `${where} from ${String(top)}`);
      }
    }
  }
  expect(hidden).toEqual([]);
  expect([...reached]).toEqual(expect.arrayContaining(['Rechts', 'Stehen', 'Spielgröße', 'Fell']));
});

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 640 } });
  test('the reason why a name is refused comes into sight', async ({ page }) => {
    await openCreator(page);
    await page.getByRole('tab', { name: 'Name' }).tap();
    const name = page.getByLabel('Vorsilbe');
    for (const [taken, reason] of [
      ['Regen', 'So heißt schon eine Katze im Wald.'],
      ['', 'Der Name braucht 2 bis 16 Buchstaben.'],
    ] as const) {
      await name.fill(taken);
      await settled(page);
      await button(page, 'Weiter').tap();
      await expect(page.getByText(reason)).toBeInViewport({ ratio: 1 });
      await expect(name).toBeInViewport({ ratio: 1 });
      await expect(name).toBeFocused();
      // Right below the field, before the help that is always there.
      const help = page.getByText('Die Endung „pfote“ kommt von selbst dazu.');
      const [why, more] = [await boxOf(page.getByText(reason)), await boxOf(help)];
      expect(why.y).toBeLessThan(more.y);
    }
  });
  test('the whole way works with taps alone', async ({ page }) => {
    await page.goto('./');
    await button(page, 'Neues Spiel').tap();
    await page.getByRole('radio', { name: 'Blau' }).locator('..').tap();
    await expect(page.getByRole('radio', { name: 'Blau' })).toBeChecked();
    await settled(page);
    await button(page, 'Mehr einstellen').tap();
    await page.getByRole('radio', { name: 'Getigert' }).locator('..').tap();
    await expect(page.getByRole('radio', { name: 'Getigert' })).toBeChecked();
    await page.getByRole('tab', { name: 'Name' }).tap();
    const offered = await page.getByLabel('Vorsilbe').inputValue();
    await button(page, 'Name würfeln').tap();
    await expect(page.getByLabel('Vorsilbe')).not.toHaveValue(offered);
    const prefix = await page.getByLabel('Vorsilbe').inputValue();
    await button(page, 'Weiter').tap();
    await expect(heading(page, 'Schwierigkeit')).toBeVisible();
    await settled(page);
    await button(page, 'Weiter').tap();
    await expect(heading(page, 'Übersicht')).toBeVisible();
    await settled(page);
    await button(page, 'Ausbildung beginnen').tap();
    await expectGame(page, `${prefix}pfote`);
  });
});

test('a save can be exported, deleted and imported again', async ({ page }, info) => {
  await createCat(page, 'Mond');
  await leaveWithoutSaving(page);
  await button(page, 'Spielstände').click();
  const waiting = page.waitForEvent('download');
  await button(page, 'Exportieren, Platz 1').click();
  const file = info.outputPath('save.json');
  await (await waiting).saveAs(file);
  await button(page, 'Löschen, Platz 1').click();
  await settled(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
  await expect(page.getByText('Platz 1 ist jetzt leer.')).toBeVisible();

  const choose = async (files: string | { name: string; mimeType: string; buffer: Buffer }) => {
    const chooser = page.waitForEvent('filechooser');
    await button(page, 'Importieren, Platz 2').click();
    await (await chooser).setFiles(files);
  };
  await choose({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{') });
  await expect(page.getByText('Die Datei ist kein lesbarer Spielstand.')).toBeVisible();
  await choose(file);
  await expect(page.getByText('Platz 2 wurde importiert.')).toBeVisible();
  await button(page, 'Laden, Platz 2').click();
  await expectGame(page, 'Mondpfote');
});

test('the longest name fits into the menu and the list of saves', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const state = atDen(9, 600);
  const prefix = 'Schwarzwaldnebel';
  const name = `${prefix}pfote`;
  Object.assign(state.player, { prefix, apprenticeName: name, currentName: name });
  await importSave(page, await saveOf(state));
  const card = page.getByRole('heading', { name });
  await expect(card).toBeVisible();
  for (const scale of SCALES) {
    await setScale(page, scale);
    await page.reload();
    await expect(card).toBeVisible();
    expect(await misfits(page), String(scale)).toEqual([]);
    await button(page, 'Zurück').click();
    await expect(page.getByText(`${name}, Tag 9`)).toBeVisible();
    expect(await misfits(page), String(scale)).toEqual([]);
    await settled(page);
    await button(page, 'Spielstände').click();
  }
});

test('without storage the guest mode starts only after a choice', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', { value: undefined });
  });
  await page.goto('./');
  await expect(heading(page, 'Clan-Katzen')).toBeVisible();
  await expect(button(page, 'Neues Spiel')).toBeDisabled();
  await button(page, 'Als Gast spielen').click();
  await button(page, 'Neues Spiel').click();
  await expect(page.getByText(/Gast/)).toBeVisible();
});

for (const [width, height] of SIZES) {
  test(`nothing is clipped or too small at ${String(width)}×${String(height)}`, async ({
    page,
  }) => {
    // Four scales with software rendering, and a machine of the CI may be half as fast.
    test.setTimeout(300_000);
    await page.setViewportSize({ width, height });
    const check = async () => {
      expect(await misfits(page), page.url()).toEqual([]);
    };
    for (const scale of SCALES) {
      await page.goto('./');
      await setScale(page, scale);
      await page.reload();
      await expect(button(page, 'Neues Spiel')).toBeEnabled();
      await check();
      await button(page, 'Einstellungen').click();
      await check();
      await settled(page);
      await button(page, 'Zurück').click();
      await settled(page);
      await button(page, 'Neues Spiel').click();
      await expect(button(page, 'Los geht’s!')).toBeVisible();
      await check();
      await settled(page);
      await button(page, 'Mehr einstellen').click();
      for (const tab of ['Fell', 'Gesicht', 'Körper', 'Name']) {
        await page.getByRole('tab', { name: tab }).click();
        await check();
      }
      await toReview(page, 'Schwarzwaldnebel');
      await check();
    }
  });
}
