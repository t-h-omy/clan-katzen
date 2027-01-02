import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { calendarAt, tickAt, TICKS_PER_HOUR } from '../../src/game/core/clock.ts';
import { atDen } from '../fixtures/den.ts';
import {
  button,
  heading,
  importSave,
  saveOf,
  settled,
  sleepTillMorning,
  stored,
} from './helpers.ts';
import { test } from './test.ts';

/** So many seconds before hunger takes the last health, at D10 10:00. */
function starvingSave(seconds = 2) {
  const state = atDen(10, 9 * 60);
  const left = seconds * 20;
  state.tick = tickAt(10, 10 * 60) - left;
  Object.assign(state, calendarAt(state.tick));
  const starvingTicks = TICKS_PER_HOUR - left;
  Object.assign(state.player, { hp: 1, hunger: 0, starvingTicks, safeTicks: 0 });
  return saveOf(state);
}
/** Keeps the save as the earlier generation and makes the latest one unreadable. */
const damageLatest = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const opening = indexedDB.open('clan-katzen');
        opening.onsuccess = () => {
          const db = opening.result;
          const slots = db.transaction('slots', 'readwrite').objectStore('slots');
          const reading = slots.get('1');
          reading.onsuccess = () => {
            const record = reading.result as { current: Uint8Array };
            const next = { ...record, previous: record.current, current: record.current.slice(1) };
            slots.put(next).onsuccess = () => {
              db.close();
              resolve();
            };
          };
        };
      }),
  );

/** Reads fail until the page sets `locked` to false. */
const lockStorage = (page: Page) =>
  page.evaluate(() => {
    const scope = window as unknown as { locked: boolean };
    scope.locked = true;
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (...args) {
      if (scope.locked) throw new DOMException('locked', 'InvalidStateError');
      return get.apply(this, args);
    };
  });

/** The screen takes no press before its words can be read. */
const readable = (death: Locator) => expect(death).toHaveCSS('opacity', '1');
const parts = (page: Page) => {
  const death = page.getByRole('dialog', { name: 'Dein Weg endet hier nicht.' });
  return {
    death,
    told: death.getByRole('status'),
    reload: death.getByRole('button', { name: 'Letzten Speicherpunkt laden' }),
    hud: page.getByRole('main', { name: 'Mondpfote', exact: true, includeHidden: true }),
  };
};
/**
 * The end comes two seconds of the game after loading. They last longer on a busy
 * computer, because the game moves only while it draws.
 */
const endOf = async (page: Page) => {
  const found = parts(page);
  await expect(found.death).toBeVisible({ timeout: 20_000 });
  return found;
};
/** The game reads its save once more before it starts, so what happens to it has to come later. */
async function startStarving(page: Page) {
  await importSave(page, await starvingSave(12));
  await expect(page.getByText('Platz 1 wurde importiert.')).toBeVisible();
  await button(page, 'Laden, Platz 1').click();
  await expect(parts(page).hud).toBeFocused();
}

test('death never saves and leads back to the last checkpoint or to the menu', async ({ page }) => {
  await importSave(page, await starvingSave());
  await expect(page.getByText('Platz 1 wurde importiert.')).toBeVisible();
  const saved = await stored(page);
  await button(page, 'Laden, Platz 1').click();

  const { death, told, reload, hud } = await endOf(page);
  await expect(told).toHaveText(
    'Dein letzter Speicherpunkt: Tag 10, 09:56 Uhr, DonnerClan-Lager.' +
      'Seitdem hast du weniger als eine Minute gespielt.',
  );
  await expect(reload).toBeFocused();
  await expect(hud).toContainText('10:00');
  // Nothing else is left to do. The world stands still. Chrome closes other
  // dialogs on the third Escape, and phones with their back gesture.
  for (let presses = 0; presses < 3; presses += 1) await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await expect(death).toBeVisible();
  await death.evaluate((dialog: HTMLDialogElement) => {
    dialog.close();
  });
  await expect(reload).toBeFocused();
  await expect(hud).toContainText('10:00');
  expect(await stored(page)).toBe(saved);

  // The game leaves the arrow keys to the dialog, so they can scroll a long text.
  await page.evaluate(() => {
    window.addEventListener('keydown', ({ defaultPrevented }) => {
      document.body.dataset['taken'] = String(defaultPrevented);
    });
  });
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('body')).toHaveAttribute('data-taken', 'false');

  await readable(death);
  await page.keyboard.press('Enter');
  await expect(death).toBeHidden();
  await expect(hud).toContainText(/09:5\d/);
  await expect(hud).toBeFocused();

  // The same moment leads to the same end.
  await endOf(page);
  await readable(death);
  await death.getByRole('button', { name: 'Zum Hauptmenü' }).click();
  await expect(heading(page, 'Clan-Katzen')).toBeVisible();
  await expect(page.getByText('Mondpfote, Tag 10')).toBeVisible();
  expect(await stored(page)).toBe(saved);
});

test('after death the save of another tab is named before it is loaded', async ({
  page,
  context,
}) => {
  await importSave(page, await starvingSave());
  await button(page, 'Laden, Platz 1').click();
  const { death, told, reload, hud } = await endOf(page);
  await expect(told).toContainText('Tag 10, 09:56 Uhr');

  const other = await context.newPage();
  await importSave(other, await saveOf(atDen(12, 7 * 60)));
  const confirm = other.getByRole('dialog').getByRole('button', { name: 'Ersetzen' });
  await expect(confirm).toBeVisible();
  await settled(other);
  await confirm.click();
  await expect(other.getByText('Platz 1 wurde importiert.')).toBeVisible();

  await readable(death);
  // A second press in the moment of naming still meant the old save.
  await told.evaluate((words) => {
    new MutationObserver((_, observer) => {
      observer.disconnect();
      document.querySelector<HTMLElement>('dialog.death .primary')?.click();
    }).observe(words, { childList: true, characterData: true, subtree: true });
  });
  await reload.press('Enter');
  await expect(told).toHaveText(
    'Dein letzter Speicherpunkt: Tag 12, 07:00 Uhr, DonnerClan-Lager.' +
      'Er wurde in einem anderen Tab gespeichert.',
  );
  await settled(page);
  await expect(death).toBeVisible();
  await expect(reload).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(death).toBeHidden();
  await expect(hud).toContainText('Tag 12');
  await expect(hud).toContainText(/07:0\d/);
});

test('after death a damaged save leads to the earlier one', async ({ page }) => {
  await startStarving(page);
  await damageLatest(page);
  const saved = await stored(page);

  const { death, told } = await endOf(page);
  await expect(told).toHaveText(
    'Dein letzter Speicherpunkt lässt sich nicht laden. In deinen Spielständen siehst du, was noch da ist.',
  );
  await expect(death.getByRole('button', { name: 'Spielstände ansehen' })).toBeFocused();
  await readable(death);
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Spielstände')).toBeVisible();
  const first = page.getByRole('listitem').first();
  await expect(first).toContainText('Der letzte Stand ist beschädigt.');
  await expect(first).toContainText(/Tag 10.*Gespeichert am \d/s);
  await expect(button(page, 'Früheren Stand laden, Platz 1')).toBeVisible();
  expect(await stored(page)).toBe(saved);
});

test('after death a failed read can be repeated and names the save before it loads', async ({
  page,
}) => {
  await startStarving(page);
  await lockStorage(page);

  const { death, told, reload } = await endOf(page);
  await expect(death.getByRole('alert')).toHaveText(
    'Der Speicherpunkt konnte nicht gelesen werden. Bitte versuche es erneut.',
  );
  await expect(told).toBeHidden();
  await readable(death);
  await reload.click();
  await expect(death.getByRole('alert')).toBeVisible();
  await page.evaluate(() => {
    (window as unknown as { locked: boolean }).locked = false;
  });
  // Marked, because a loaded game would soon end in the same words again.
  await death.evaluate((dialog) => {
    dialog.dataset['first'] = 'yes';
  });
  await reload.click();
  await expect(told).toContainText('Tag 10, 09:40 Uhr');
  await settled(page);
  await expect(death).toHaveAttribute('data-first', 'yes');
  await expect(death.getByRole('alert')).toBeHidden();
  await reload.click();
  await expect(death).toBeHidden();
});

test('a quick second or held Enter does not skip the death after a fatal sleep', async ({
  page,
}) => {
  const state = atDen(9, 21 * 60);
  Object.assign(state.player, { hp: 5, hunger: 0 });
  await sleepTillMorning(page, state, 'Enter');

  const { death, told, reload, hud } = parts(page);
  await expect(told).toHaveText(
    'Dein letzter Speicherpunkt: Tag 9, 21:00 Uhr, DonnerClan-Lager.' +
      'Seitdem hast du weniger als eine Minute gespielt.',
  );
  // It opens again and is still dark after 600 ms. A tap then was meant for the game.
  await reload.evaluate(async (loads: HTMLButtonElement) => {
    loads.closest('dialog')?.close();
    await new Promise((resolve) => setTimeout(resolve, 600));
    loads.click();
  });
  await readable(death);
  await page.keyboard.press('Enter');
  await expect(death).toBeHidden();
  await expect(hud).toContainText('Tag 9');
  await expect(hud).toContainText(/21:0\d/);
});
