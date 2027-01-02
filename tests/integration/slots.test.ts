import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import { createSaver } from '../../src/app/slots/saver.ts';
import { openDurableStore, openGuestStore } from '../../src/app/slots/storage.ts';
import { GAME_VERSION } from '../../src/app/version.ts';
import type { GameState } from '../../src/game/core/state.ts';
import type { Backend, SlotRecord } from '../../src/game/persistence/backend.ts';
import { emptyRecord, memoryBackend } from '../../src/game/persistence/backend.ts';
import { DATABASE, indexedDbBackend } from '../../src/game/persistence/indexed-db.ts';
import type { SlotStore } from '../../src/game/persistence/slot-store.ts';
import { createSlotStore } from '../../src/game/persistence/slot-store.ts';
import { createSession } from '../../src/game/systems/session.ts';
import packageJson from '../../package.json' with { type: 'json' };
import { sliceGame } from '../fixtures/game.ts';
import {
  codecFixture,
  encodeText,
  legacyCodec,
  legacySave,
  legacyState,
  toObject,
} from '../fixtures/saves.ts';

function gameWith(hunger: number): GameState {
  const state = sliceGame();
  state.player.hunger = hunger;
  return state;
}
const hungerIn = async (store: SlotStore) => {
  const read = await store.inspect('1');
  return 'envelope' in read ? read.envelope.payload.player.hunger : read.status;
};
const damage = async (backend: Backend, ...fields: ('current' | 'previous')[]) => {
  const record = await backend.read('1');
  const next: SlotRecord = { ...record, revision: record.revision + 1 };
  for (const field of fields) next[field] = encodeText('{"broken":');
  await backend.swap(record.revision, next, '1');
  return next.revision;
};

const kinds: [string, () => Backend][] = [
  ['IndexedDB', () => indexedDbBackend({ factory: new IDBFactory() })],
  ['guest memory', memoryBackend],
];

describe.each(kinds)('slots in %s', (_, makeBackend) => {
  it('rotates two generations and links them', async () => {
    const backend = makeBackend();
    const store = createSlotStore(backend, codecFixture());
    expect(await store.inspect('1')).toEqual({ slotId: '1', revision: 0, status: 'empty' });
    await store.create('1', 0, gameWith(50), false);
    await store.commit('1', 1, gameWith(51));
    const third = await store.commit('1', 2, gameWith(52));
    expect(third).toMatchObject({ ok: true, revision: 3 });
    const { current, previous } = await backend.read('1');
    if (!current || !previous) throw new Error('missing generation');
    expect(toObject(current)).toMatchObject({
      parentSaveId: toObject(previous).saveId,
      payload: { player: { hunger: 52 } },
    });
    expect(toObject(previous).payload.player.hunger).toBe(51);
  });

  it('lets only one of two tabs with the same revision win', async () => {
    const backend = makeBackend();
    const [a, b] = [1, 2].map(() => createSlotStore(backend, codecFixture()));
    if (!a || !b) throw new Error('fixture');
    await a.create('1', 0, gameWith(50), false);
    const results = await Promise.all([
      a.commit('1', 1, gameWith(60)),
      b.commit('1', 1, gameWith(70)),
    ]);
    expect(results.filter(({ ok }) => ok)).toHaveLength(1);
    expect(results.find(({ ok }) => !ok)).toMatchObject({ problem: 'conflict' });
    const { revision, previous } = await backend.read('1');
    expect(revision).toBe(2);
    expect(previous && toObject(previous).payload.player.hunger).toBe(50);
  });

  it('offers the dated previous save and never rotates damage over it', async () => {
    const backend = makeBackend();
    const store = createSlotStore(backend, codecFixture());
    await store.create('1', 0, gameWith(50), false);
    await store.commit('1', 1, gameWith(51));
    const revision = await damage(backend, 'current');
    const read = await store.inspect('1');
    expect(read).toMatchObject({
      status: 'previous',
      problem: 'malformed',
      envelope: { payload: { player: { hunger: 50 } } },
    });
    expect(read).toHaveProperty('envelope.createdAt');
    await store.commit('1', revision, gameWith(55));
    const { previous } = await backend.read('1');
    expect(previous && toObject(previous).payload.player.hunger).toBe(50);
  });

  it('reports both generations as lost instead of starting over', async () => {
    const backend = makeBackend();
    const store = createSlotStore(backend, codecFixture());
    await store.create('1', 0, gameWith(50), false);
    const revision = await damage(backend, 'current', 'previous');
    expect(await store.inspect('1')).toMatchObject({ status: 'lost' });
    expect(await store.create('1', revision, gameWith(1), false)).toMatchObject({
      problem: 'occupied',
    });
    expect(await store.exportSlot('1')).toMatchObject({ problem: 'empty' });
  });

  it('keeps the old game as a backup after a confirmed overwrite', async () => {
    const backend = makeBackend();
    const store = createSlotStore(backend, codecFixture());
    await store.create('1', 0, gameWith(50), false);
    expect(await store.create('1', 1, gameWith(90), false)).toMatchObject({ problem: 'occupied' });
    expect(await store.create('1', 1, gameWith(90), true)).toMatchObject({
      ok: true,
      envelope: { parentSaveId: null },
    });
    expect((await backend.read('1')).previous).toBeNull();
    const backup = await store.exportSlot('1', 'replaced');
    expect(backup.ok && toObject(backup.file.bytes).payload.player.hunger).toBe(50);
  });

  it('keeps old tabs out after a deletion', async () => {
    const backend = makeBackend();
    const store = createSlotStore(backend, codecFixture());
    await store.create('1', 0, gameWith(50), false);
    expect(await store.remove('1', 1)).toEqual({ ok: true, revision: 2 });
    expect(await store.commit('1', 1, gameWith(51))).toMatchObject({ problem: 'conflict' });
    expect(await store.commit('1', 2, gameWith(51))).toMatchObject({ problem: 'empty' });
    expect(await store.inspect('1')).toMatchObject({ status: 'empty', revision: 2 });
    expect(await backend.readLastSlot()).toBeNull();
  });

  it('finds the last slot, or the newest usable save', async () => {
    const backend = makeBackend();
    const store = createSlotStore(backend, codecFixture());
    expect(await store.lastPlayable()).toBeUndefined();
    await store.create('2', 0, gameWith(50), false);
    await store.create('3', 0, gameWith(50), false);
    await store.create('1', 0, gameWith(50), false);
    expect(await store.lastPlayable()).toMatchObject({ slotId: '1' });
    await damage(backend, 'current');
    expect(await store.lastPlayable()).toMatchObject({ slotId: '3' });
  });

  it('exports and imports into an empty or confirmed slot only', async () => {
    const store = createSlotStore(makeBackend(), codecFixture());
    await store.create('1', 0, gameWith(50), false);
    const exported = await store.exportSlot('1');
    if (!exported.ok) throw new Error('export');
    const { name, bytes } = exported.file;
    expect(name).toBe('donnerclan_Mondpfote_tag-1.json');
    const consent = { overwrite: false, migrate: false };
    expect(await store.importFile('2', 0, bytes, consent)).toMatchObject({
      ok: true,
      envelope: { slotId: '2', parentSaveId: toObject(bytes).saveId, payload: gameWith(50) },
    });
    expect(await store.importFile('2', 1, bytes, consent)).toMatchObject({ problem: 'occupied' });
    const broken = await store.importFile('1', 1, encodeText('{}'), {
      ...consent,
      overwrite: true,
    });
    expect(broken).toMatchObject({ ok: false, problem: 'malformed' });
    expect(await store.inspect('1')).toMatchObject({ status: 'ready', revision: 1 });
  });

  it('migrates a stored game with its original bytes, or not at all', async () => {
    const backend = makeBackend();
    const old = await legacySave();
    const slot = { slotId: '1', previous: null, replaced: null, unmigrated: null } as const;
    await backend.swap(0, { ...slot, revision: 1, current: old }, '1');
    const before = await backend.read('1');
    const failing = createSlotStore(backend, legacyCodec('invalid'));
    expect(await failing.migrate('1', 1)).toMatchObject({ problem: 'invalidState' });
    expect(await backend.read('1')).toEqual(before);

    const store = createSlotStore(backend, legacyCodec());
    expect(await store.inspect('1')).toMatchObject({ status: 'older' });
    expect(await store.migrate('1', 1)).toMatchObject({ ok: true, revision: 2 });
    expect((await backend.read('1')).unmigrated).toEqual(old);
    expect(await store.inspect('1')).toMatchObject({ status: 'ready' });
    expect(await store.migrate('1', 2)).toMatchObject({ ok: false });
  });

  it('imports an older file only with consent and keeps its bytes', async () => {
    const backend = makeBackend();
    const store = createSlotStore(backend, legacyCodec());
    const old = await legacySave();
    const consent = { overwrite: false, migrate: false };
    expect(await store.importFile('1', 0, old, consent)).toMatchObject({ problem: 'olderSchema' });
    expect((await backend.read('1')).revision).toBe(0);
    const imported = await store.importFile('1', 0, old, { ...consent, migrate: true });
    expect(imported).toMatchObject({ ok: true, envelope: { payload: legacyState() } });
    expect((await backend.read('1')).unmigrated).toEqual(old);
  });

  it('leaves a save of a newer game alone', async () => {
    const backend = makeBackend();
    await createSlotStore(backend, legacyCodec()).create('1', 0, legacyState(), false);
    const store = createSlotStore(backend, codecFixture());
    expect(await store.inspect('1')).toMatchObject({ status: 'newer' });
  });
});

describe('SAVE-04 interrupted IndexedDB writes', () => {
  async function prepared() {
    const factory = new IDBFactory();
    const store = createSlotStore(indexedDbBackend({ factory, timeoutMs: 50 }), codecFixture());
    await store.create('1', 0, gameWith(50), false);
    return { factory, store };
  }
  const connect = (factory: IDBFactory) =>
    new Promise<IDBDatabase>((resolve) => {
      const request = factory.open(DATABASE);
      request.onsuccess = () => {
        resolve(request.result);
      };
    });

  it.each([
    ['quota', 'QuotaExceededError'],
    ['unavailable', 'UnknownError'],
  ])('keeps the old pair on a %s failure', async (problem, name) => {
    const { factory, store } = await prepared();
    const prototype = Object.getPrototypeOf(
      (await connect(factory)).transaction('slots').objectStore('slots'),
    ) as IDBObjectStore;
    const put = vi.spyOn(prototype, 'put').mockImplementation(() => {
      throw new DOMException('injected', name);
    });
    expect(await store.commit('1', 1, gameWith(60))).toMatchObject({ ok: false, problem });
    put.mockRestore();
    expect(await hungerIn(store)).toBe(50);
    expect(await store.commit('1', 1, gameWith(60))).toMatchObject({ ok: true, revision: 2 });
  });

  it('writes neither record nor pointer when the second put fails', async () => {
    const { factory, store } = await prepared();
    const prototype = Object.getPrototypeOf(
      (await connect(factory)).transaction('slots').objectStore('slots'),
    ) as IDBObjectStore;
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const original = prototype.put;
    const put = vi.spyOn(prototype, 'put').mockImplementation(function (
      this: IDBObjectStore,
      value: unknown,
      key?: IDBValidKey,
    ) {
      if (this.name === 'pointers') throw new DOMException('injected', 'AbortError');
      return original.call(this, value, key);
    });
    const result = await store.create('2', 0, gameWith(60), false);
    put.mockRestore();
    expect(result).toMatchObject({ ok: false, problem: 'aborted' });
    expect(await store.inspect('2')).toMatchObject({ status: 'empty', revision: 0 });
    expect(await store.lastPlayable()).toMatchObject({ slotId: '1' });
  });

  it('gives up reading and writing while another tab holds the write lock', async () => {
    const { factory, store } = await prepared();
    const impatient = indexedDbBackend({ factory, timeoutMs: 30 });
    const record = await impatient.read('1');
    const other = (await connect(factory)).transaction('slots', 'readwrite').objectStore('slots');
    let holding = true;
    const hold = () => {
      if (holding) other.get('1').onsuccess = hold;
    };
    hold();
    const next = { ...record, revision: 2, current: encodeText('late') };
    const write = await impatient.swap(1, next, '1');
    const read = await createSlotStore(impatient, codecFixture()).commit('1', 1, gameWith(60));
    holding = false;
    expect(write).toEqual({ ok: false, problem: 'blocked' });
    expect(read).toMatchObject({ ok: false, problem: 'blocked' });
    expect(await hungerIn(store)).toBe(50);
  });

  it('takes a new connection if the old one has been cut without a word', async () => {
    const factory = new IDBFactory();
    const open = factory.open.bind(factory);
    let database: IDBDatabase | undefined;
    vi.spyOn(factory, 'open').mockImplementation((...names) => {
      const request = open(...names);
      request.addEventListener('success', () => {
        database = request.result;
      });
      return request;
    });
    const store = createSlotStore(indexedDbBackend({ factory }), codecFixture());
    await store.create('1', 0, gameWith(50), false);
    database?.close();
    expect(await hungerIn(store)).toBe(50);
    database?.close();
    expect(await store.commit('1', 1, gameWith(60))).toMatchObject({ ok: true, revision: 2 });
    expect(await hungerIn(store)).toBe(60);
  });

  it('does not wait for a connection that has gone dead, and takes a new one', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const factory = new IDBFactory();
      const store = createSlotStore(indexedDbBackend({ factory }), codecFixture());
      await store.create('1', 0, gameWith(50), false);
      const prototype = Object.getPrototypeOf(await connect(factory)) as IDBDatabase;
      // eslint-disable-next-line @typescript-eslint/unbound-method
      const original = prototype.transaction;
      const silent = { abort: () => undefined, objectStore: () => ({ get: () => ({}) }) };
      let isDead = true;
      const transaction = vi.spyOn(prototype, 'transaction').mockImplementation(function (
        this: IDBDatabase,
        ...names
      ) {
        return isDead ? (silent as unknown as IDBTransaction) : original.apply(this, names);
      });
      const open = vi.spyOn(factory, 'open');
      const backend = indexedDbBackend({ factory });
      const reading = backend.read('1').catch((error: unknown) => error);
      await vi.waitFor(() => {
        expect(transaction).toHaveBeenCalledTimes(1);
      });
      await vi.advanceTimersByTimeAsync(10_000);
      expect(await reading).toMatchObject({ problem: 'blocked' });
      const next = { slotId: '1', revision: 2, current: encodeText('late') } as const;
      const writing = backend.swap(1, { ...emptyRecord('1'), ...next }, '1');
      await vi.waitFor(() => {
        expect(transaction).toHaveBeenCalledTimes(2);
      });
      // It is asked to give up, and does not even answer to that.
      await vi.advanceTimersByTimeAsync(12_000);
      expect(await writing).toEqual({ ok: false, problem: 'blocked' });
      isDead = false;
      expect((await backend.read('1')).revision).toBe(1);
      expect(open).toHaveBeenCalledTimes(3);
      transaction.mockRestore();
    } finally {
      vi.useRealTimers();
    }
  });

  it('finds out about a save that can no longer be stopped, and never waits for ever', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const factory = new IDBFactory();
      const backend = indexedDbBackend({ factory });
      await createSlotStore(backend, codecFixture()).create('1', 0, gameWith(50), false);
      const prototype = Object.getPrototypeOf(await connect(factory)) as IDBDatabase;
      const committing = {
        abort: () => {
          throw new DOMException('too late', 'InvalidStateError');
        },
        objectStore: () => ({ get: () => ({}) }),
        oncomplete: () => undefined,
      };
      const transaction = vi.spyOn(prototype, 'transaction');
      const next = { ...emptyRecord('1'), revision: 2, current: encodeText('mine') };
      /** The answer to a save while this happens to it. */
      const swapWhile = async (happens: () => Promise<unknown>) => {
        transaction.mockClear();
        transaction.mockReturnValueOnce(committing as unknown as IDBTransaction);
        const answers: unknown[] = [];
        const writing = indexedDbBackend({ factory }).swap(1, next, '1');
        void writing.then((answer) => answers.push(answer));
        await vi.waitFor(() => {
          expect(transaction).toHaveBeenCalledTimes(1);
        });
        await vi.advanceTimersByTimeAsync(19_900);
        expect(answers).toEqual([]);
        await happens();
        await vi.advanceTimersByTimeAsync(200);
        return writing;
      };
      const blocked = { ok: false, problem: 'blocked' };
      // It is told at the last moment.
      const isDone = () => {
        committing.oncomplete();
        return Promise.resolve();
      };
      expect(await swapWhile(isDone)).toEqual({ ok: true });
      // Nothing comes, and nothing has been written.
      expect(await swapWhile(() => Promise.resolve())).toEqual(blocked);
      // Another tab was faster.
      const other = { ...next, current: encodeText('else') };
      expect(await swapWhile(() => backend.swap(1, other, '1'))).toEqual(blocked);
      // Nothing comes, but everything has been written. The silent connection is not asked again.
      const close = vi.spyOn(prototype, 'close');
      const arrives = async () => {
        await backend.swap(2, { ...other, revision: 1 }, '1');
        await backend.swap(1, next, '1');
      };
      expect(await swapWhile(arrives)).toEqual({ ok: true });
      expect(close).toHaveBeenCalledTimes(1);
      close.mockRestore();
      transaction.mockRestore();
    } finally {
      vi.useRealTimers();
    }
  });

  it('writes again if the browser has given up on its own', async () => {
    const { factory, store } = await prepared();
    const prototype = Object.getPrototypeOf(
      (await connect(factory)).transaction('slots').objectStore('slots'),
    ) as IDBObjectStore;
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const original = prototype.put;
    let left = 1;
    const put = vi.spyOn(prototype, 'put').mockImplementation(function (
      this: IDBObjectStore,
      ...args
    ) {
      if (left > 0) {
        left -= 1;
        this.transaction.abort();
      }
      return original.apply(this, args);
    });
    expect(await store.commit('1', 1, gameWith(60))).toMatchObject({ ok: true, revision: 2 });
    put.mockRestore();
    expect(await hungerIn(store)).toBe(60);
  });

  it('never saves over a game from a newer version', async () => {
    const { factory } = await prepared();
    const backend = indexedDbBackend({ factory });
    const record = await backend.read('1');
    if (!record.current) throw new Error('fixture');
    const newer = encodeText(JSON.stringify({ ...toObject(record.current), schemaVersion: 2 }));
    await backend.swap(1, { ...record, revision: 2, current: newer }, '1');
    const store = createSlotStore(backend, codecFixture());
    expect(await store.commit('1', 2, gameWith(60))).toMatchObject({ problem: 'newerSchema' });
    expect((await backend.read('1')).current).toEqual(newer);
  });

  it('gives up on a database that cannot be opened', async () => {
    const factory = new IDBFactory();
    vi.spyOn(factory, 'open').mockReturnValue({} as IDBOpenDBRequest);
    const store = createSlotStore(indexedDbBackend({ factory, timeoutMs: 20 }), codecFixture());
    expect(await store.create('1', 0, gameWith(50), false)).toMatchObject({ problem: 'blocked' });
  });
});

describe('opening storage', () => {
  it('does not enter guest mode silently when storage is denied', async () => {
    const denied = () => {
      throw new DOMException('denied', 'SecurityError');
    };
    expect(await openDurableStore(denied)).toBeUndefined();
    expect(await openDurableStore(() => undefined)).toBeUndefined();
  });

  it('creates and reloads a game through the real composition', async () => {
    const factory = new IDBFactory();
    const store = await openDurableStore(() => factory);
    expect(await store?.create('1', 0, sliceGame(), false)).toMatchObject({ ok: true });
    const reopened = await openDurableStore(() => factory);
    expect(await reopened?.lastPlayable()).toMatchObject({
      status: 'ready',
      envelope: { payload: sliceGame(), gameVersion: packageJson.version },
    });
    expect(GAME_VERSION).toBe(packageJson.version);
    expect(await openGuestStore().inspect('1')).toMatchObject({ status: 'empty' });
  });

  it('moves a cat out of a wall in its own slot and refuses the same file as an import', async () => {
    const state = sliceGame();
    // Middle of the high rock, as a change of the map could leave it behind.
    Object.assign(state.player.pos, { x: 24.5, y: 8.5 });
    const raw = await codecFixture().encode({ slotId: '1', parentSaveId: null, payload: state });
    if (!raw.ok) throw new Error(raw.problem);
    const factory = new IDBFactory();
    const record = { ...emptyRecord('1'), revision: 1, current: raw.bytes };
    await indexedDbBackend({ factory }).swap(0, record, '1');
    const store = await openDurableStore(() => factory);
    if (!store) throw new Error('no storage');
    const read = await store.inspect('1');
    if (read.status !== 'ready') throw new Error(read.status);
    expect(read.corrections).toHaveLength(1);
    expect(read.envelope.payload.player.pos).not.toEqual(state.player.pos);
    expect({ ...read.envelope.payload, player: null }).toEqual({ ...state, player: null });

    const options = { overwrite: false, migrate: false };
    expect(await store.importFile('2', 0, raw.bytes, options)).toMatchObject({
      ok: false,
      problem: 'invalidState',
    });
    const exported = await store.exportSlot('1');
    if (!exported.ok) throw new Error(exported.problem);
    expect(await store.importFile('2', 0, exported.file.bytes, options)).toMatchObject({
      ok: true,
    });
    // The game itself never writes such a save.
    expect(await store.create('3', 0, state, false)).toMatchObject({ ok: true });
    expect(await store.inspect('3')).toMatchObject({ status: 'ready', corrections: [] });
  });
});

describe('saver', () => {
  async function playing(generation = 1) {
    const store = createSlotStore(memoryBackend(), codecFixture());
    await store.create('1', 0, sliceGame(), false);
    const session = createSession(sliceGame(), {}, generation);
    const saver = createSaver({ store, session, slotId: '1', revision: 1 });
    return { store, session, saver };
  }

  it('holds the game while writing and merges reasons in order', async () => {
    const { store, session, saver } = await playing();
    session.step();
    saver.request('manual', 'day');
    saver.request('manual');
    expect(saver.status.kind).toBe('pending');
    const flushed = saver.flush();
    await Promise.resolve();
    expect(saver.status.kind).toBe('saving');
    expect(session.step().advanced).toBe(false);
    saver.request('return');
    expect(await flushed).toBe(true);
    expect(saver.status.kind).toBe('pending');
    expect(await store.inspect('1')).toMatchObject({
      revision: 2,
      envelope: { reason: 'day', payload: { checkpoint: { reasons: ['day', 'manual'] } } },
    });
    expect(session.step().advanced).toBe(true);
    await Promise.all([saver.flush(), saver.flush()]);
    expect(await store.inspect('1')).toMatchObject({ revision: 3, envelope: { reason: 'return' } });
  });

  it('stays unsaved after a failure, continues, and saves on retry', async () => {
    const { store, session, saver } = await playing();
    vi.spyOn(store, 'commit').mockResolvedValueOnce({ ok: false, problem: 'quota', details: [] });
    saver.request('manual');
    expect(await saver.flush()).toBe(false);
    expect(saver.status).toEqual({ kind: 'unsaved', problem: 'quota', held: false });
    expect(session.snapshot().checkpoint.reasons).toEqual(['creation']);
    expect(session.step().advanced).toBe(true);
    const file = await saver.emergencyExport();
    expect(file.ok && file.file.name).toBe('donnerclan_Mondpfote_tag-1_notexport.json');
    expect(await saver.flush()).toBe(true);
    expect(saver.status.kind).toBe('saved');
  });

  it('can still save after an error before or in the middle of a save', async () => {
    const { store, session, saver } = await playing();
    const reported = vi.fn();
    vi.stubGlobal('reportError', reported);
    vi.spyOn(session, 'capture').mockImplementationOnce(() => {
      throw new Error('broken on purpose');
    });
    saver.request('manual');
    expect(await saver.flush()).toBe(false);
    vi.spyOn(store, 'commit').mockRejectedValueOnce(new Error('broken on purpose'));
    expect(await saver.flush()).toBe(false);
    expect(saver.status).toEqual({ kind: 'unsaved', problem: 'unavailable', held: false });
    expect(reported).toHaveBeenCalledTimes(2);
    // The game does not wait for the lost answer.
    expect(session.step().advanced).toBe(true);
    expect(await saver.flush()).toBe(true);
    expect(saver.status.kind).toBe('saved');
    vi.unstubAllGlobals();
  });

  it('lists every reason that still waits, also after optional and mandatory failures', async () => {
    const { store, saver } = await playing();
    vi.spyOn(store, 'commit')
      .mockResolvedValueOnce({ ok: false, problem: 'quota', details: [] })
      .mockResolvedValueOnce({ ok: false, problem: 'quota', details: [] });
    expect(saver.reasons).toEqual([]);
    saver.request('manual');
    expect(await saver.flush()).toBe(false);
    expect(saver.reasons).toEqual(['manual']);
    saver.request('day');
    expect(await saver.flush(true)).toBe(false);
    expect(saver.status).toMatchObject({ kind: 'unsaved', held: true });
    saver.request('return');
    expect(saver.reasons).toEqual(['day', 'return', 'manual']);
    expect(await saver.flush()).toBe(true);
    expect(saver.reasons).toEqual([]);
    expect(await store.inspect('1')).toMatchObject({
      revision: 2,
      envelope: { payload: { checkpoint: { reasons: ['day', 'return', 'manual'] } } },
    });
  });

  it('allows an emergency export at zero hunger without replacing the checkpoint', async () => {
    const state = sliceGame();
    const store = createSlotStore(memoryBackend(), codecFixture());
    await store.create('1', 0, state, false);
    state.player.hunger = 0;
    const session = createSession(state, {}, 1);
    const saver = createSaver({ store, session, slotId: '1', revision: 1 });
    expect(session.capture(['manual'])).toEqual({ ok: false, reason: 'illegal' });
    const result = await saver.emergencyExport();
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.problem);
    expect(result.file.name).toContain('_notexport');
    expect(
      await store.importFile('2', 0, result.file.bytes, { overwrite: false, migrate: false }),
    ).toMatchObject({ ok: true });
    expect(await store.inspect('1')).toMatchObject({
      revision: 1,
      envelope: { payload: { player: { hunger: 90 } } },
    });
    saver.retire();
    session.dispose();
  });

  it('keeps the game held after a failed mandatory save', async () => {
    const { store, session, saver } = await playing();
    vi.spyOn(store, 'commit').mockResolvedValueOnce({ ok: false, problem: 'quota', details: [] });
    saver.request('tutorial');
    expect(await saver.flush(true)).toBe(false);
    expect(session.step().advanced).toBe(false);
    expect(await saver.flush()).toBe(true);
    expect(session.step().advanced).toBe(true);
    expect(await store.inspect('1')).toMatchObject({ envelope: { reason: 'tutorial' } });
  });

  it('ignores receipts of a retired session', async () => {
    const { session, saver } = await playing(1);
    const next = createSession(sliceGame(), {}, 2);
    const capture = next.capture(['manual']);
    if (!capture.ok) throw new Error('capture');
    const { operation } = capture;
    expect(next.settleWrite({ generation: 1, operation, committed: true })).toBe(false);
    expect(next.settleWrite({ generation: 2, operation: 9, committed: true })).toBe(false);
    expect(next.step().advanced).toBe(false);
    saver.request('manual');
    const flushed = saver.flush();
    saver.retire();
    session.dispose();
    expect(await flushed).toBe(false);
    expect(next.settleWrite({ generation: 2, operation, committed: true })).toBe(true);
    expect(next.step().advanced).toBe(true);
  });

  it('keeps input that arrives during a write', () => {
    const session = createSession(
      sliceGame(),
      {
        movement: (state, { held }) => ({
          patch: { player: { ...state.player, facing: held.move } },
        }),
      },
      1,
    );
    const capture = session.capture(['manual']);
    if (!capture.ok) throw new Error('capture');
    const command = { type: 'MoveInput', vector: { x: 1, y: 0 } } as const;
    expect(session.enqueue({ generation: 1, step: 0, seq: 1, command }).status).toBe('queued');
    session.settleWrite({ generation: 1, operation: capture.operation, committed: true });
    expect(session.step().state.player.facing).toEqual({ x: 1, y: 0 });
  });

  it('never captures a dead cat', () => {
    const dead = sliceGame();
    dead.player.hp = 0;
    expect(createSession(dead, {}, 1).capture(['manual'])).toEqual({
      ok: false,
      reason: 'illegal',
    });
  });
});
