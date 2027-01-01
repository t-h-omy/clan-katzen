import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { sliceGame } from '../fixtures/game.ts';
import { test } from './test.ts';

type Storage = typeof import('../../src/app/slots/storage.ts');
type Task = 'create' | 'commit' | 'read';

/** The dev server hands out single modules, so real IndexedDB runs without any UI. */
const run = (page: Page, task: Task, hunger = 0, expected = 0) => {
  const state = sliceGame();
  state.player.hunger = hunger;
  return page.evaluate(
    async ({ task, state, expected }) => {
      const url = new URL('src/app/slots/storage.ts', document.baseURI).href;
      const { openDurableStore } = (await import(url)) as Storage;
      const store = await openDurableStore();
      if (!store) throw new Error('storage denied');
      if (task === 'create') return (await store.create('1', expected, state, false)).ok;
      if (task === 'commit') return (await store.commit('1', expected, state)).ok;
      const read = await store.inspect('1');
      const saved = 'envelope' in read ? read.envelope.payload.player.hunger : null;
      return { status: read.status, revision: read.revision, saved };
    },
    { task, state, expected },
  );
};

test('a reload finds the save and only one of two tabs may replace it', async ({
  page,
  context,
}) => {
  await page.goto('./');
  expect(await run(page, 'create', 50)).toBe(true);
  await page.reload();
  expect(await run(page, 'read')).toEqual({ status: 'ready', revision: 1, saved: 50 });

  const other = await context.newPage();
  await other.goto('./');
  const results = await Promise.all([run(page, 'commit', 60, 1), run(other, 'commit', 70, 1)]);
  expect(results.filter(Boolean)).toHaveLength(1);
  expect(await run(page, 'read')).toEqual({
    status: 'ready',
    revision: 2,
    saved: results[0] ? 60 : 70,
  });
});

test('closing the tab while saving leaves the old or the new game', async ({ page, context }) => {
  await page.goto('./');
  await run(page, 'create', 50);
  let revision = 1;
  let saved = 50;
  for (const delay of [0, 2, 5, 10, 20, 40]) {
    const tab = await context.newPage();
    await tab.goto('./');
    const write = run(tab, 'commit', saved + 1, revision).catch(() => 'closed');
    await page.waitForTimeout(delay);
    await tab.close();
    await write;
    const after = await run(page, 'read');
    expect([
      { status: 'ready', revision, saved },
      { status: 'ready', revision: revision + 1, saved: saved + 1 },
    ]).toContainEqual(after);
    ({ revision, saved } = after as { revision: number; saved: number });
  }
});
