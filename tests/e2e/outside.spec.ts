import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { atDen } from '../fixtures/den.ts';
import { lessonAt } from '../fixtures/lesson.ts';
import { loaded } from '../fixtures/loaded.ts';
import { button, dialog, fillDisk, heading, importSave, saveOf, settled } from './helpers.ts';
import { hudOf, runOn, saveNow, start } from './steering.ts';
import { test } from './test.ts';

/*
 * What browsers, phones and other tabs do to the page while somebody plays.
 */

/** Chrome puts two elements in the place of each piece of text, also in whatever comes later. */
const translate = (page: Page) =>
  page.evaluate(() => {
    const font = () => document.createElementNS('http://www.w3.org/1999/xhtml', 'font');
    const change = (root: Node) => {
      const words: Text[] = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) words.push(walker.currentNode as Text);
      for (const word of words) {
        if (!word.data.trim() || word.parentElement?.closest('font, script, style')) continue;
        const [outer, inner] = [font(), font()];
        inner.append(word.data);
        outer.append(inner);
        word.replaceWith(outer);
      }
    };
    change(document.body);
    new MutationObserver((changes) => {
      for (const { addedNodes } of changes) {
        for (const node of addedNodes) if (node.isConnected) change(node.parentElement ?? node);
      }
    }).observe(document.body, { childList: true, subtree: true });
  });

test('no browser offers to translate the page', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('translate', 'no');
  await expect(page.locator('meta[name="google"]')).toHaveAttribute('content', 'notranslate');
});

test('a translator of another kind does not stop the game', async ({ page }) => {
  await start(page, loaded('pile', 9, 600));
  await translate(page);
  // Each of these brings words and takes them away again.
  await page.keyboard.press('KeyQ');
  await runOn(page, 1000);
  await page.keyboard.press('Escape');
  await saveNow(page);
  await page.keyboard.press('Escape');
  await runOn(page, 1500);
  await page.keyboard.press('KeyI');
  const bag = dialog(page, 'Dein Beutel');
  await expect(bag).toBeVisible();
  await settled(page);
  await page.keyboard.press('KeyI');
  await expect(bag).toBeHidden();
  await page.keyboard.press('KeyE');
  const pile = dialog(page, 'Frischbeutehaufen');
  await expect(pile).toBeVisible();
  await settled(page);
  await pile
    .getByRole('button', { name: /ablegen/ })
    .first()
    .click();
  await settled(page);
  await page.keyboard.press('Escape');
  await expect(pile).toBeHidden();
  await page.keyboard.down('KeyS');
  await runOn(page, 3000);
  await page.keyboard.up('KeyS');
  await page.keyboard.press('Escape');
  await expect(dialog(page, 'Pause')).toBeVisible();
});

test('the end of a lesson works behind a translator as well', async ({ page }) => {
  await start(page, lessonAt('report'));
  await translate(page);
  await page.keyboard.press('KeyE');
  const talk = dialog(page, 'Birkenfeder');
  await expect(talk).toBeVisible();
  await settled(page);
  await page.keyboard.press('KeyE');
  await settled(page);
  for (let pages = 0; pages < 6 && (await talk.isVisible()); pages += 1) {
    await page.keyboard.press('KeyE');
    await settled(page);
  }
  await expect(page.getByRole('dialog').or(hudOf(page)).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await runOn(page, 6000);
  await expect(hudOf(page)).toBeVisible();
});

test('two fingers enlarge the menu but not the game', async ({ page }) => {
  const limit = () => page.locator('meta[name="viewport"]').getAttribute('content');
  await importSave(page, await saveOf(atDen(9, 600)));
  expect(await limit()).not.toContain('maximum-scale');
  await button(page, 'Laden, Platz 1').click();
  await expect(hudOf(page)).toBeFocused();
  await expect.poll(limit).toContain('maximum-scale=1');
  // Without a step nothing would be unsaved, and nobody would be asked.
  await page.keyboard.press('KeyW');
  await page.keyboard.press('Escape');
  await settled(page);
  await dialog(page, 'Pause').getByRole('button', { name: 'Hauptmenü' }).click();
  await settled(page);
  await button(page, 'Beenden').click();
  await expect(heading(page, 'Clan-Katzen')).toBeVisible();
  expect(await limit()).not.toContain('maximum-scale');
});

/** Something writes for so long that everybody else has to wait. */
async function holdStorage(page: Page) {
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

test('a slow storage is no silence', async ({ page }) => {
  const note = page.getByText('Einen Moment noch …');
  await importSave(page, await saveOf(atDen(9, 600)));
  let letGo = await holdStorage(page);
  await button(page, 'Laden, Platz 1').click();
  await expect(note).toBeVisible();
  await letGo();
  await expect(hudOf(page)).toBeFocused();
  await expect(note).toBeHidden();
  await expect(hudOf(page)).toContainText('Tag 9');

  // Somebody does not want to wait and looks at something else.
  await page.reload();
  await expect(button(page, 'Fortsetzen')).toBeEnabled();
  letGo = await holdStorage(page);
  await button(page, 'Fortsetzen').click();
  await expect(note).toBeVisible();
  await button(page, 'Mitwirkende').click();
  await expect(heading(page, 'Mitwirkende')).toBeVisible();
  await letGo();
  await expect(note).toBeHidden();
  await expect(heading(page, 'Mitwirkende')).toBeVisible();
});

test('in the first lesson only a slow save is told', async ({ page }) => {
  await start(page, lessonAt('chase'));
  const letGo = await holdStorage(page);
  await page.keyboard.press('Escape');
  const pause = dialog(page, 'Pause');
  await settled(page);
  await pause.getByRole('button', { name: 'Speichern' }).click();
  await page.keyboard.press('Escape');
  await expect(pause).toBeHidden();
  // The world stands still until the answer comes, and after a second it says why.
  const note = hudOf(page).getByText('Wird gespeichert …');
  await expect(note).toBeVisible();
  await letGo();
  await expect(note).toBeHidden();
});

test('a full disk is told once, and the file that fails as well', async ({ page }) => {
  await start(page, atDen(9, 600));
  await fillDisk(page);
  await page.keyboard.press('Escape');
  const pause = dialog(page, 'Pause');
  await settled(page);
  await pause.getByRole('button', { name: 'Speichern' }).click();
  const alert = pause.getByRole('alert');
  await expect(alert).toHaveText(/^Nicht gespeichert\. Der Speicher ist voll\./);
});

test('whoever asks for it in the address learns how evenly the page draws', async ({ page }) => {
  const rate = page.locator('.picture-rate');
  await page.goto('./');
  await expect(page.locator('canvas')).toHaveCount(1);
  await expect(rate).toHaveCount(0);
  await page.goto('./?bildrate');
  await expect(rate).toContainText(/\d+ Bilder in der Sekunde/);
  await expect(rate).toContainText(/Letzte Minute: \d+ zu spät, längste Pause \d+ ms/);
});
