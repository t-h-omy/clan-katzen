import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { openDurableStore, openGuestStore } from '../../src/app/slots/storage.ts';
import { emptyRecord } from '../../src/game/persistence/backend.ts';
import { digest } from '../../src/game/persistence/codec.ts';
import { indexedDbBackend } from '../../src/game/persistence/indexed-db.ts';
import { sliceGame } from '../fixtures/game.ts';
import { codecFixture, encodeText, resign, toObject } from '../fixtures/saves.ts';

/** Reconstruct the four fields absent from a K05/K06 creation save. */
async function beforeMovement() {
  const codec = codecFixture({ gameVersion: '0.1.0' });
  const encoded = await codec.encode({ slotId: '1', parentSaveId: null, payload: sliceGame() });
  if (!encoded.ok) throw new Error(encoded.details.join());
  return resign(encoded.bytes, ({ player, world }) => {
    for (const key of ['gait', 'regenAtStep', 'winded']) Reflect.deleteProperty(player, key);
    Reflect.deleteProperty(world, 'discoveries');
  });
}

describe('earlier schema 1 creation saves', () => {
  it('fills only missing movement and discovery defaults, leaving original bytes intact', async () => {
    const bytes = await beforeMovement();
    const factory = new IDBFactory();
    const backend = indexedDbBackend({ factory });
    await backend.swap(0, { ...emptyRecord('1'), revision: 1, current: bytes }, '1');
    const store = await openDurableStore(() => factory);
    const read = await store?.inspect('1');
    if (read?.status !== 'ready') throw new Error('schema 1 save unavailable');
    expect(read.envelope.payload).toStrictEqual(sliceGame());
    expect(read.envelope.sha256).toBe(await digest(read.envelope.payload));
    expect((await backend.read('1')).current).toEqual(bytes);
    const imported = await store?.importFile('2', 0, bytes, { overwrite: false, migrate: false });
    expect(imported).toMatchObject({ ok: true, envelope: { payload: sliceGame() } });
  });

  it('checks original bytes and rejects partial, progressed and otherwise malformed games', async () => {
    const bytes = await beforeMovement();
    const store = openGuestStore();
    const load = (file: Uint8Array<ArrayBuffer>) =>
      store.importFile('1', 0, file, { overwrite: false, migrate: false });
    const badChecksum = encodeText(JSON.stringify({ ...toObject(bytes), sha256: '0'.repeat(64) }));
    expect(await load(badChecksum)).toMatchObject({ problem: 'badChecksum' });
    for (const changed of [
      await resign(bytes, ({ player }) => (player.gait = 'idle')),
      await resign(bytes, ({ world }) => (world.activeStep = 12)),
      await resign(bytes, ({ world }) => (world.target = { zone: 'sand' })),
      await resign(bytes, ({ player }) => (player.hp = -1)),
    ]) {
      expect(await load(changed)).toMatchObject({ problem: 'invalidState' });
    }
    expect(await store.inspect('1')).toMatchObject({ status: 'empty' });
  });
});
