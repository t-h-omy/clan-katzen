import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { button, heading, misfits, SCALES, setScale, settled, SIZES, stored } from './helpers.ts';
import { atOnce, middle } from './steering.ts';

async function openCreator(page: Page, slot = 1) {
  await page.goto('./');
  await button(page, 'Neues Spiel').click();
  await button(page, `Hier beginnen, Platz ${String(slot)}`).click();
  await expect(heading(page, 'Deine Katze')).toBeVisible();
}
async function toReview(page: Page, name: string) {
  await page.getByRole('tab', { name: 'Name' }).click();
  await page.getByLabel('Vorsilbe').fill(name);
  await button(page, 'Weiter').click();
  await expect(heading(page, 'Schwierigkeit')).toBeVisible();
  // At the same spot, a quicker press would be the second half of a double click.
  await settled(page);
  await button(page, 'Weiter').click();
  await expect(heading(page, 'Übersicht')).toBeVisible();
  await settled(page);
}
async function expectGame(page: Page, name: string) {
  const hud = page.getByRole('main', { name, exact: true });
  await expect(hud).toBeVisible();
  await expect(hud.getByRole('meter', { name: 'Gesundheit' })).toHaveAttribute(
    'aria-valuenow',
    '100',
  );
  await expect(button(page, 'Pause')).toBeEnabled();
}
async function createCat(page: Page, name: string) {
  await openCreator(page);
  await toReview(page, name);
  await button(page, 'Ausbildung beginnen').click();
  await expectGame(page, `${name}pfote`);
}
async function leaveWithoutSaving(page: Page) {
  // Let the clock advance so there is always unsaved progress to confirm.
  await expect(page.getByText(/^06:(?!00)\d\d$/)).toBeVisible();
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
/** Writes fail with a full disk until the page sets `full` to false. */
const fillDisk = (page: Page) =>
  page.evaluate(() => {
    const scope = window as unknown as { full: boolean };
    scope.full = true;
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (scope.full) throw new DOMException('full', 'QuotaExceededError');
      return put.apply(this, args);
    };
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
  await toReview(page, 'Mond');
  await button(page, 'Zurück').click();
  await settled(page);
  await button(page, 'Zurück').click();
  await expect(page.getByLabel('Vorsilbe')).toHaveValue('Mond');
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
  await button(page, 'Neues Spiel').click();
  await button(page, 'Ersetzen, Platz 1').click();
  await settled(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Ersetzen' }).click();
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
  await expect(heading(page, 'Wähle einen Platz')).toBeFocused();
  await reach('Hier beginnen, Platz 1');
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

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 640 } });
  test('the whole way works with taps alone', async ({ page }) => {
    await page.goto('./');
    await button(page, 'Neues Spiel').tap();
    await button(page, 'Hier beginnen, Platz 1').tap();
    await page.getByRole('radio', { name: 'Getigert' }).locator('..').tap();
    await expect(page.getByRole('radio', { name: 'Getigert' })).toBeChecked();
    await page.getByRole('tab', { name: 'Name' }).tap();
    await button(page, 'Name würfeln').tap();
    const prefix = await page.getByLabel('Vorsilbe').inputValue();
    expect(prefix).not.toBe('');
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
    // Four scales with software rendering.
    test.setTimeout(180_000);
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
      await settled(page);
      await button(page, 'Hier beginnen, Platz 1').click();
      for (const tab of ['Fell', 'Gesicht', 'Körper', 'Name']) {
        await page.getByRole('tab', { name: tab }).click();
        await check();
      }
      await toReview(page, 'Schwarzwaldnebel');
      await check();
    }
  });
}
