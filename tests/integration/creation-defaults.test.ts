import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { gameRules, withSupply } from '../../src/app/rules.ts';
import { huntDefaults } from '../../src/app/slots/hunt-defaults.ts';
import { playDefaults } from '../../src/app/slots/play-defaults.ts';
import { questDefaults } from '../../src/app/slots/quest-defaults.ts';
import { openDurableStore, openGuestStore } from '../../src/app/slots/storage.ts';
import { content } from '../../src/game/content/index.ts';
import { portionsOf } from '../../src/game/core/ledger.ts';
import type { GameState } from '../../src/game/core/state.ts';
import { emptyRecord } from '../../src/game/persistence/backend.ts';
import type { RawEnvelope } from '../../src/game/persistence/codec.ts';
import { digest } from '../../src/game/persistence/codec.ts';
import { indexedDbBackend } from '../../src/game/persistence/indexed-db.ts';
import { joinLessons } from '../../src/game/systems/quests.ts';
import { createSession } from '../../src/game/systems/session.ts';
import { atDen } from '../fixtures/den.ts';
import { sliceGame } from '../fixtures/game.ts';
import { lessonAt } from '../fixtures/lesson.ts';
import { codecFixture, encodeText, resign, toObject } from '../fixtures/saves.ts';
import { walkingGame } from '../fixtures/walk.ts';

async function save(payload: GameState) {
  const codec = codecFixture({ gameVersion: '0.1.0' });
  const encoded = await codec.encode({ slotId: '1', parentSaveId: null, payload });
  if (!encoded.ok) throw new Error(encoded.details.join());
  return encoded.bytes;
}

/** Everything that K11 added. Before it nobody could hunt, and one lesson was all there was. */
function forgetHunt(state: GameState) {
  for (const key of ['species', 'scent', 'drinkAtStep', 'action']) {
    Reflect.deleteProperty(state.player, key);
  }
  Reflect.deleteProperty(state.tutorial, 'preyAtStep');
  for (const zone of Object.values(state.world.zones)) Reflect.deleteProperty(zone, 'prey');
  const { T01 } = state.quests;
  state.quests = T01 ? { T01 } : {};
}

/** Everything that K10 added. Before it nobody knew the player and no border was marked. */
function forgetLessons(state: GameState) {
  forgetHunt(state);
  state.quests = {};
  state.markers = {};
  for (const cat of Object.values(state.npcs)) {
    for (const key of ['relationship', 'bondToday', 'talksToday', 'binding']) {
      Reflect.deleteProperty(cat, key);
    }
  }
  Reflect.deleteProperty(state.schedule.daily, 'helped');
  Reflect.deleteProperty(state.chronicle, 'achievements');
}

/** Everything that K09 added. Before it the camp was empty and its prey never spoiled. */
function forgetSupply(state: GameState) {
  forgetLessons(state);
  state.npcs = {};
  state.freshKill = sliceGame().freshKill;
  Reflect.deleteProperty(state, 'chronicle');
  for (const key of ['departures', 'needs', 'daily', 'emergencyDay']) {
    Reflect.deleteProperty(state.schedule, key);
  }
  for (const zone of Object.values(state.world.zones)) {
    zone.population = 1;
    Reflect.deleteProperty(zone, 'spots');
  }
}

/** Reconstruct the four fields absent from a K05/K06 creation save. */
const beforeMovement = async () =>
  resign(await save(sliceGame()), (state) => {
    forgetSupply(state);
    const { player, world } = state;
    for (const key of ['gait', 'regenAtStep', 'winded']) Reflect.deleteProperty(player, key);
    Reflect.deleteProperty(world, 'discoveries');
  });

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

describe('first lessons from before the ball of moss', () => {
  const load = async (file: Uint8Array<ArrayBuffer>) => {
    const store = openGuestStore();
    const result = await store.importFile('1', 0, file, { overwrite: false, migrate: false });
    return result.ok ? result.envelope.payload : result;
  };
  /** Four seconds of walking stood where the play stands by now, as the first of three steps. */
  const oldLesson = async (now: GameState, walk: unknown, stepIndex: number) =>
    resign(await save(now), ({ quests: { T01 } }) => {
      if (!T01) throw new Error('no lesson');
      for (const id of ['chase', 'stalk', 'pounce']) Reflect.deleteProperty(T01.objectives, id);
      Object.assign(T01, { stepIndex, objectives: { ...T01.objectives, walk } });
    });

  it.each([0, 50, 3950])('play from the start after %i ms of walking', async (walk) => {
    const old = sliceGame();
    expect(await load(await oldLesson(old, walk, 0))).toEqual(old);
  });

  it('go on with the leader once the walk is over', async () => {
    const old = lessonAt('naming');
    expect(old.quests['T01']).toMatchObject({ stepIndex: 3 });
    expect(await load(await oldLesson(old, 4000, 1))).toEqual(old);
  });

  it.each(['home', 'report', 'over'] as const)('stay where they are at: %s', async (stage) => {
    const old = lessonAt(stage);
    const loaded = await load(await oldLesson(old, 4000, 2));
    expect(loaded).toEqual(old);
    expect(await load(await save(loaded as GameState))).toEqual(old);
  });

  it('do not ask a cat to play that already has its name', async () => {
    // It was named on the way, and its walk was still too short.
    const old = lessonAt('home');
    expect(await load(await oldLesson(old, 1200, 0))).toEqual(old);
  });

  it('are refused if they are damaged or already have a ball', async () => {
    const old = lessonAt('naming');
    for (const walk of [-50, 4001, '4000', null]) {
      expect(await load(await oldLesson(old, walk, 1))).toMatchObject({ problem: 'invalidState' });
    }
    for (const change of [
      (objectives: Record<string, unknown>) => (objectives['chase'] = 3),
      (objectives: Record<string, unknown>) => (objectives['name'] = 'yes'),
    ]) {
      const bytes = await resign(await oldLesson(old, 4000, 1), ({ quests: { T01 } }) => {
        change(T01?.objectives ?? {});
      });
      expect(await load(bytes)).toMatchObject({ problem: 'invalidState' });
    }
  });

  it('change in no other version of the game', async () => {
    const bytes = await oldLesson(sliceGame(), 0, 0);
    const old = JSON.parse(new TextDecoder().decode(bytes)) as RawEnvelope;
    expect(playDefaults(old)).not.toBe(old.payload);
    for (const other of [{ schemaVersion: 2 }, { gameVersion: '0.2.0' }]) {
      expect(playDefaults({ ...old, ...other })).toBe(old.payload);
    }
    for (const quests of [undefined, null, {}, { T01: null }, { T01: { objectives: 4 } }]) {
      const payload = { ...old.payload, quests: quests as never };
      expect(playDefaults({ ...old, payload })).toBe(payload);
    }
  });
});

describe('schema 1 saves from before the clan was fed', () => {
  const load = async (file: Uint8Array<ArrayBuffer>) => {
    const store = openGuestStore();
    const result = await store.importFile('1', 0, file, { overwrite: false, migrate: false });
    return result.ok ? result.envelope.payload : result;
  };

  it.each([
    ['a first day at noon', 1, 12 * 60],
    ['the evening of day nine', 9, 21 * 60],
    ['an hour before dawn', 9, 5 * 60],
  ])('brings cats, a good pile and the meals so far into %s', async (_, day, minute) => {
    const old = atDen(day, minute);
    // What such a game had played apart from the clan must stay.
    old.player.hunger = 33;
    old.world.discoveries = ['pile'];
    const bytes = await resign(await save(old), forgetSupply);
    const loaded = (await load(bytes)) as GameState;
    expect(loaded).toMatchObject({ tick: old.tick, player: { hunger: 33 } });
    expect(loaded.world.discoveries).toEqual(['pile']);
    expect(Object.keys(loaded.npcs)).toHaveLength(16);
    expect(loaded.schedule.lastBoundary).toBe(old.schedule.lastBoundary);
    const fed = Object.values(loaded.npcs).filter(({ fedToday }) => fedToday);
    expect(fed).toHaveLength(minute === 12 * 60 ? 5 : 16);
    expect(portionsOf(loaded.freshKill)).toBe(minute === 12 * 60 ? 22 : 17);
    expect(loaded.freshKill.every(({ spoilAtTick }) => spoilAtTick > loaded.tick)).toBe(true);
    // From here on it is an ordinary game.
    const session = createSession(loaded, gameRules, 1);
    for (let step = 0; step < 800; step++) session.step();
    const later = session.snapshot();
    expect(later.tick).toBe(loaded.tick + 800);
    expect(await load(await save(later))).toEqual(later);
  });

  it('starts the training in a game that already lived from the pile', async () => {
    const old = atDen(9, 21 * 60);
    old.tutorial.stage = 'T01';
    Object.assign(old, joinLessons({ ...old, quests: {} }, content.quests));
    Object.assign(old.npcs['reed'] ?? {}, { nourishment: 1 });
    const loaded = (await load(await resign(await save(old), forgetLessons))) as GameState;
    const fresh = sliceGame();
    expect(loaded.quests).toEqual({ T01: { ...fresh.quests['T01'], startedTick: old.tick } });
    expect(loaded.markers).toEqual(fresh.markers);
    expect(loaded.schedule.daily.helped).toBe(0);
    expect(loaded.npcs['birch']).toMatchObject({
      relationship: fresh.npcs['birch']?.relationship,
      binding: { kind: 'quest', id: 'T01' },
    });
    // Its own days stay as they were.
    expect(loaded.npcs['reed']).toMatchObject({ nourishment: 1, fedToday: true });
    expect(loaded).toMatchObject({ tick: old.tick, freshKill: old.freshKill });
    expect(loaded.chronicle).toEqual({ reports: old.chronicle.reports, achievements: [] });
    expect(await load(await save(loaded))).toEqual(loaded);
  });

  it('brings the hunt into a game in the middle of its first lesson', async () => {
    const old = lessonAt('home');
    const loaded = (await load(await resign(await save(old), forgetHunt))) as GameState;
    // Nothing else has changed: the first lesson goes on where it was.
    expect(loaded).toEqual(old);
    expect(loaded.quests).toHaveProperty('T01');
    expect(loaded.quests).not.toHaveProperty('T02');
  });

  it('goes on with the second lesson where the training used to end', async () => {
    const old = lessonAt('over');
    // Such a game ran on freely, with nobody waiting for anything.
    const bytes = await resign(await save(old), (state) => {
      forgetHunt(state);
      for (const cat of Object.values(state.npcs)) Reflect.deleteProperty(cat, 'binding');
    });
    const loaded = (await load(bytes)) as GameState;
    expect(loaded.quests['T02']).toMatchObject({ status: 'active', stepIndex: 0 });
    expect(loaded.npcs['birch']?.binding).toEqual({ kind: 'companion', id: 'T02' });
    expect(loaded.world.zones.sand.prey).toEqual([]);
    expect(loaded.player).toMatchObject({ species: [], scent: { isOn: false, step: 0 } });
    expect(await load(await save(loaded))).toEqual(loaded);
    const game = walkingGame(loaded);
    game.leaveFor('sand');
    game.wait(100);
    expect(game.now().quests['T02']).toMatchObject({ stepIndex: 1 });
  });

  it('refuses a game that has lost the hunt but some of its fields', async () => {
    const bytes = await save(lessonAt('over'));
    for (const keep of [
      (state: GameState) => (state.player.species = []),
      (state: GameState) => (state.player.scent = { isOn: false, step: 0 }),
      (state: GameState) => (state.tutorial.preyAtStep = 0),
      (state: GameState) => (state.world.zones.sand.prey = []),
    ]) {
      const damaged = await resign(bytes, (state) => {
        forgetHunt(state);
        keep(state);
      });
      expect(await load(damaged)).toMatchObject({ problem: 'invalidState' });
    }
  });

  it('fills nothing in for any other version of the game', async () => {
    const bytes = await resign(await save(atDen(9, 21 * 60)), forgetLessons);
    const old = JSON.parse(new TextDecoder().decode(bytes)) as RawEnvelope;
    expect(questDefaults(old).quests).toHaveProperty('T01');
    for (const other of [{ schemaVersion: 2 }, { gameVersion: '0.2.0' }]) {
      expect(questDefaults({ ...old, ...other })).toBe(old.payload);
      expect(huntDefaults({ ...old, ...other })).toBe(old.payload);
    }
  });

  it('leaves a game alone whose training is over', async () => {
    const old = atDen(9, 21 * 60);
    const loaded = (await load(await resign(await save(old), forgetLessons))) as GameState;
    expect(loaded.quests['T01']).toMatchObject({ status: 'completed' });
    expect(Object.values(loaded.npcs).filter(({ binding }) => binding)).toEqual([]);
    expect(loaded.tutorial.stage).toBe('done');
  });

  it.each<[string, (state: GameState) => void]>([
    ['a quest', (state) => (state.quests = sliceGame().quests)],
    ['borders', (state) => (state.markers = sliceGame().markers)],
    ['one bond', (state) => Object.assign(state.npcs['reed'] ?? {}, { relationship: 20 })],
    ['counted help', (state) => (state.schedule.daily.helped = 0)],
    ['achievements', (state) => (state.chronicle.achievements = [])],
    [
      'a pinned quest',
      (state) => {
        // It would fit the lesson that such a game gets.
        state.tutorial.stage = 'T01';
        state.world.pinnedQuest = 'T01';
      },
    ],
  ])('refuses a game that has lost everything of the training but %s', async (_, keep) => {
    const damaged = await resign(await save(atDen(9, 21 * 60)), (state) => {
      forgetLessons(state);
      keep(state);
    });
    expect(await load(damaged)).toMatchObject({ problem: 'invalidState' });
  });

  it('refuses damaged games and those that carry only some of the new fields', async () => {
    const bytes = await resign(await save(atDen(9, 21 * 60)), forgetSupply);
    for (const damage of [
      (state: GameState) => (state.player.hunger = 101),
      (state: GameState) => (state.freshKill = [{} as never]),
      (state: GameState) => (state.day = 8),
      (state: GameState) => (state.chronicle = { reports: [] } as never),
      (state: GameState) => (state.schedule.needs = {}),
      (state: GameState) => (state.world.zones.camp.spots = []),
      (state: GameState) => (state.npcs = withSupply(sliceGame()).npcs),
    ]) {
      expect(await load(await resign(bytes, damage))).toMatchObject({ problem: 'invalidState' });
    }
  });
});
