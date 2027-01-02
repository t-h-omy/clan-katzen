import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';
import type { GameState } from '../../src/game/core/state.ts';
import { codecFixture } from '../fixtures/saves.ts';

export const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: true });
export const heading = (page: Page, name: string) => page.getByRole('heading', { name, level: 1 });
export const dialog = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
/** Panels and questions ignore presses for 400 ms, so that a double click cannot hit them. */
export const settled = (page: Page) => page.waitForTimeout(500);
/** After a rest the hours pass first, and only then the report can be read and closed. */
export const settledAwake = (page: Page) => page.waitForTimeout(1900);
/** The mentor comes unasked, perhaps in the middle of a press, and waits longer. */
export const settledUnasked = (page: Page) => page.waitForTimeout(1300);
/** One step back in the browser that stays on this page. Firefox does not tell the test about all. */
export const goBack = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((arrive) => {
        const look = () => {
          arrive();
        };
        window.addEventListener('popstate', look, { once: true });
        window.history.back();
      }),
  );
/**
 * Presses while the panel ignores presses. A slow machine gets ten times as long for it. Not
 * at once, since the second half of a double press never reaches the panel at all.
 */
export async function pressEarly(panel: Locator, press: () => Promise<void>) {
  // Unlike the locator, this still works if the press has closed the panel.
  const opened = await panel.evaluateHandle((dialog: HTMLElement) => {
    const settleMs = getComputedStyle(dialog).getPropertyValue('--settle-ms');
    dialog.style.setProperty('--settle-ms', String(Number(settleMs) * 10));
    return dialog;
  });
  await settled(panel.page());
  await press();
  await opened.evaluate((dialog) => {
    dialog.style.removeProperty('--settle-ms');
  });
}

/** The short way into a new game. It takes the first free place. */
export async function openQuick(page: Page) {
  await page.goto('./');
  await button(page, 'Neues Spiel').click();
  await expect(button(page, 'Los geht’s!')).toBeVisible();
}
/** Everything that can be chosen for the cat. */
export async function openCreator(page: Page) {
  await openQuick(page);
  // The next press may hit the same spot. This soon it would count as half of a double press.
  await settled(page);
  await button(page, 'Mehr einstellen').click();
  await expect(page.getByRole('tab', { name: 'Fell' })).toBeVisible();
}
export async function toReview(page: Page, name: string) {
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
export async function expectGame(page: Page, name: string) {
  await expect(page.getByRole('main', { name, exact: true })).toBeVisible();
  await expect(button(page, 'Pause')).toBeEnabled();
}
export async function createCat(page: Page, name: string) {
  await openQuick(page);
  await page.getByLabel('Name', { exact: true }).fill(name);
  await settled(page);
  await button(page, 'Los geht’s!').click();
  await expectGame(page, `${name}pfote`);
}
/** Writes fail with a full disk until the page sets `full` to false. */
export const fillDisk = (page: Page) =>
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
/** Something writes for so long that everybody else has to wait until the returned call. */
export async function holdStorage(page: Page) {
  await page.evaluate(async () => {
    const scope = window as unknown as { free: boolean };
    scope.free = false;
    const [info] = await indexedDB.databases();
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(info?.name ?? '');
      request.onsuccess = () => {
        resolve(request.result);
      };
      request.onerror = () => {
        reject(new Error('open failed'));
      };
    });
    const [name = ''] = db.objectStoreNames;
    const store = db.transaction([...db.objectStoreNames], 'readwrite').objectStore(name);
    const again = () => {
      if (scope.free) db.close();
      else store.count().onsuccess = again;
    };
    again();
  });
  return () =>
    page.evaluate(() => {
      (window as unknown as { free: boolean }).free = true;
    });
}

/** A running game as a file to import. */
export async function saveOf(payload: GameState) {
  const encoded = await codecFixture().encode({ slotId: '1', parentSaveId: null, payload });
  if (!encoded.ok) throw new Error(encoded.details.join(', '));
  return { name: 'save.json', mimeType: 'application/json', buffer: Buffer.from(encoded.bytes) };
}
export async function importSave(page: Page, file: Awaited<ReturnType<typeof saveOf>>, slot = 1) {
  await page.goto('./');
  await button(page, 'Spielstände').click();
  // The next press may hit the same spot. This soon it would count as half of a double press.
  await settled(page);
  const chooser = page.waitForEvent('filechooser');
  await button(page, `Importieren, Platz ${String(slot)}`).click();
  await (await chooser).setFiles(file);
  await settled(page);
}
/** Starts the game at its den and chooses the night with this key. */
export async function sleepTillMorning(page: Page, state: GameState, key: 'Enter' | 'Space') {
  await importSave(page, await saveOf(state));
  await button(page, 'Laden, Platz 1').click();
  await expect(button(page, /Schülerbau ansehen/)).toBeVisible();
  await page.keyboard.press('KeyE');
  const den = page.getByRole('dialog', { name: 'Schülerbau' });
  await expect(den).toBeVisible();
  await settled(page);
  await den.getByRole('button', { name: 'Bis zum Morgen schlafen' }).press(key);
  await expect(den).toBeHidden();
  // A second press that stays down. It must not close what the sleep leads to.
  await pressEarly(page.getByRole('dialog'), () => page.keyboard.down(key));
  await page.waitForTimeout(2000);
  await page.keyboard.down(key);
  await page.waitForTimeout(300);
  await page.keyboard.up(key);
}

/** Screen sizes and text sizes of the test plan. */
export const SIZES = [
  [360, 640],
  [640, 360],
  // What the browser of a small phone on its side leaves below its address bar.
  [640, 276],
  [800, 600],
  [1280, 720],
  [1920, 1080],
] as const;
export const SCALES = [85, 100, 125, 150] as const;
export const setScale = (page: Page, scale: number) =>
  page.evaluate((value) => {
    localStorage.setItem('clan-katzen.preferences', JSON.stringify({ scale: value }));
  }, scale);

/**
 * What sticks out sideways, is cut off or too small to press. Thumbs need more room while the
 * world moves.
 */
export const misfits = (page: Page, inGame = 56) =>
  page.evaluate((thumb) => {
    const found: string[] = [];
    const parts =
      'button, .option, input, h1, h2, h3, h4, p, li, dialog, .content, .panel-content, ' +
      '.vital, .vital > span, .supply > span, .hud-time > span, .cluster .name';
    for (const element of document.querySelectorAll(parts)) {
      const box = element.getBoundingClientRect();
      // Boxes of one pixel are only read aloud.
      if (box.width <= 1 || element.closest('[hidden]')) continue;
      const name = `${element.tagName} ${element.textContent}`;
      if (box.left < -1 || box.right > innerWidth + 1) found.push(`${name} outside`);
      // A ring and its name lie around the button that a lesson asks for.
      const isCramped = element.scrollWidth > element.clientWidth + 1;
      if (isCramped && !element.matches('.wanted')) found.push(`${name} clipped`);
      const isCutOff = element.scrollHeight > element.clientHeight + 1;
      if (isCutOff && getComputedStyle(element).overflowY === 'hidden')
        found.push(`${name} cannot scroll`);
      const target = element.matches('button, .option, input[type=text]');
      const least = element.closest('.hud, .turn-hint') ? thumb : 44;
      if (target && Math.min(box.width, box.height) < least - 0.1) found.push(`${name} small`);
    }
    const footer = document.querySelector('.screen > footer')?.getBoundingClientRect();
    if (footer && footer.bottom > innerHeight + 1) found.push('footer outside');
    return found;
  }, inGame);
/** Buttons on top that cannot be scrolled to or lie under something else. */
export const unreachable = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    // A question lies within its panel and over it.
    const top = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body;
    for (const element of top.querySelectorAll('button')) {
      if (!element.checkVisibility({ visibilityProperty: true })) continue;
      element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const box = element.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      if (!element.contains(hit)) found.push(element.ariaLabel ?? element.textContent);
    }
    return found;
  });
/** Parts of the HUD that lie on each other. */
export const overlaps = (page: Page) =>
  page.evaluate(() => {
    const boxes = [
      ...document.querySelectorAll(
        '.hud-status, .vitals, .supply, .hud-time, .hud-buttons, .hud-messages > *, .scents, .prompt, .key-hint, .stick, .cluster button, .cluster .name, .turn-hint',
      ),
    ]
      .filter((element) => element.checkVisibility({ visibilityProperty: true }))
      .map((element) => ({ element, box: element.getBoundingClientRect() }));
    const found: string[] = [];
    for (const [index, { element, box }] of boxes.entries()) {
      for (const { element: other, box: next } of boxes.slice(index + 1)) {
        if (element.contains(other) || !box.width || !next.width) continue;
        const wide = Math.min(box.right, next.right) - Math.max(box.left, next.left);
        const high = Math.min(box.bottom, next.bottom) - Math.max(box.top, next.top);
        if (wide > 1 && high > 1) found.push(`${element.className} on ${other.className}`);
      }
    }
    return found;
  });
/** Whether what is on the screen now fits in each text size. */
export async function fits(page: Page, what: string) {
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

/** Everything the slots hold, to prove that nothing was written. */
export const stored = (page: Page) =>
  page.evaluate(async () => {
    const all: unknown[] = [];
    for (const { name } of await indexedDB.databases()) {
      if (!name) continue;
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(name);
        request.onsuccess = () => {
          resolve(request.result);
        };
        request.onerror = () => {
          reject(new Error('open failed'));
        };
      });
      for (const store of db.objectStoreNames) {
        all.push(
          await new Promise((resolve) => {
            const request = db.transaction(store).objectStore(store).getAll();
            request.onsuccess = () => {
              resolve(request.result);
            };
          }),
        );
      }
      db.close();
    }
    return JSON.stringify(all);
  });
