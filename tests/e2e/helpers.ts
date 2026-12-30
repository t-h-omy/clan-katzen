import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import type { GameState } from '../../src/game/core/state.ts';
import { codecFixture } from '../fixtures/saves.ts';

export const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: true });
export const heading = (page: Page, name: string) => page.getByRole('heading', { name, level: 1 });

/** A running game as a file to import. */
export async function saveOf(payload: GameState) {
  const encoded = await codecFixture().encode({ slotId: '1', parentSaveId: null, payload });
  if (!encoded.ok) throw new Error(encoded.details.join(', '));
  return { name: 'save.json', mimeType: 'application/json', buffer: Buffer.from(encoded.bytes) };
}
export async function importSave(page: Page, file: Awaited<ReturnType<typeof saveOf>>) {
  await page.goto('./');
  await button(page, 'Spielstände').click();
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Importieren, Platz 1').click();
  await (await chooser).setFiles(file);
}
/** Starts the game at its den and chooses the night with this key. */
export async function sleepTillMorning(page: Page, state: GameState, key: 'Enter' | 'Space') {
  await importSave(page, await saveOf(state));
  await button(page, 'Laden, Platz 1').click();
  await expect(button(page, /Schülerbau ansehen/)).toBeVisible();
  await page.keyboard.press('KeyE');
  const den = page.getByRole('dialog', { name: 'Schülerbau' });
  await den.getByRole('button', { name: 'Bis zum Morgen schlafen' }).press(key);
  // A second press that stays down. It must not close what the sleep leads to.
  await page.waitForTimeout(150);
  await page.keyboard.down(key);
  await expect(den).toBeHidden();
  await page.waitForTimeout(2000);
  await page.keyboard.down(key);
  await page.waitForTimeout(300);
  await page.keyboard.up(key);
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
