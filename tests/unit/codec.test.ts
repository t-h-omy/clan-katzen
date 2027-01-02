import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY, calendarAt } from '../../src/game/core/clock.ts';
import { closeLedger, openLedger } from '../../src/game/core/ledger.ts';
import type { GameState, PreyItem } from '../../src/game/core/state.ts';
import { MAX_REPORTS, PREY_KINDS, ZONE_IDS } from '../../src/game/core/state.ts';
import { MAX_SAVE_BYTES } from '../../src/game/persistence/codec.ts';
import { canonicalize, parseStrict } from '../../src/game/persistence/json.ts';
import { rulesForState, sliceGame } from '../fixtures/game.ts';
import {
  codecFixture,
  encodeText,
  legacyCodec,
  legacySave,
  resign,
  toObject,
} from '../fixtures/saves.ts';

const codec = codecFixture();
async function encode(payload: GameState = sliceGame()) {
  const result = await codec.encode({ slotId: '1', parentSaveId: null, payload });
  if (!result.ok) throw new Error(result.details.join());
  return result.bytes;
}

describe('canonical JSON', () => {
  it('follows the RFC 8785 example', () => {
    const value = {
      numbers: [333333333.33333329, 1e30, 4.5, 2e-3, 0.000000000000000000000000001],
      string: '\u20ac$\u000F\u000aA\'\u0042\u0022\u005c\\"/',
      literals: [null, true, false],
    };
    expect(canonicalize(value)).toBe(
      '{"literals":[null,true,false],"numbers":[333333333.3333333,1e+30,4.5,0.002,1e-27],' +
        '"string":"€$\\u000f\\nA\'B\\"\\\\\\\\\\"/"}',
    );
  });

  it('sorts keys by UTF-16 code unit', () => {
    const keys = ['\u20ac', '\r', '\ufb33', '1', '\ud83d\ude00', '\u0080', '\u00f6'];
    const sorted = ['\r', '1', '\u0080', '\u00f6', '\u20ac', '\ud83d\ude00', '\ufb33'];
    const text = canonicalize(Object.fromEntries(keys.map((key) => [key, 0])));
    expect(Object.keys(JSON.parse(`{"x":0,${text.slice(1)}`) as object)).toEqual(
      expect.arrayContaining(sorted),
    );
    expect(text).toBe(`{${sorted.map((key) => `${JSON.stringify(key)}:0`).join()}}`);
  });

  it.each([[NaN], [Infinity], ['\ud800'], [undefined], [{ a: undefined }], [1n]])(
    'refuses %s',
    (value) => {
      expect(() => canonicalize(value)).toThrow(SyntaxError);
    },
  );
});

describe('strict parser', () => {
  it('reads what JSON.parse reads', () => {
    const text = ' { "a" : [ 1 , -0.5e2 , "\\u00e4\\n" , true , null , { } , [ ] ] , "b":"" } ';
    expect(parseStrict(text)).toEqual(JSON.parse(text));
  });

  it.each([
    '{"a":1,"a":2}',
    '{"a":1,"\\u0061":2}',
    '{"__proto__":{}}',
    '"\\ud800"',
    '1e999',
    '9007199254740993',
    '01',
    '[1,]',
    '{"a"}',
    '{a:1}',
    '"line\nbreak"',
    '"\\x"',
    '[1] 2',
    '',
    'nul',
    '['.repeat(40) + ']'.repeat(40),
    '['.repeat(100_000),
  ])('refuses %.20s', (text) => {
    expect(() => parseStrict(text)).toThrow(SyntaxError);
  });
});

/** Every bounded list full, on day 10,000. */
function largestGame(): GameState {
  const state = sliceGame();
  state.tick = 9_999 * TICKS_PER_DAY + 77;
  Object.assign(state, calendarAt(state.tick));
  const item = (kind: PreyItem['kind'], portions: number): PreyItem => {
    const id = `prey/${state.world.nextId++}`;
    return {
      id,
      kind,
      remainingPortions: portions,
      caughtAtTick: state.tick,
      spoilAtTick: (9_999 + rulesForState.spoilDays) * TICKS_PER_DAY,
      rootCatchId: id,
      source: 'player',
      actorId: 'player',
    };
  };
  const fill = <T>(length: number, make: (index: number) => T) =>
    Array.from({ length }, (_, i) => make(i));
  state.freshKill = fill(rulesForState.pileCapacity, () => item('mouse', 1));
  state.player.prey = fill(4, (i) => item(PREY_KINDS[i] ?? 'mouse', 1));
  const { herbSpots } = rulesForState;
  state.player.herbs = herbSpots.slice(0, 3).map(({ id, herb }) => ({
    id: `herb/${state.world.nextId++}`,
    kind: herb,
    spotId: id,
    gatheredTick: state.tick,
  }));
  for (const zone of ZONE_IDS) {
    state.world.zones[zone].ground = fill(64, () => ({
      item: item('mouse', 1),
      pos: { zone, x: 1.123456, y: 2.654321 },
    }));
    state.world.zones[zone].spots = herbSpots
      .filter((spot) => spot.zone === zone)
      .map(({ id }) => ({ id, readyDay: 10_002 }));
  }
  const full = rulesForState.pileCapacity;
  const cats = Object.values(state.npcs);
  const fed = cats.length;
  state.chronicle.reports = fill(MAX_REPORTS, (index) => {
    const daily = openLedger(full, 20);
    daily.incoming.npc = fed;
    daily.eaten.clan = fed;
    return closeLedger(daily, {
      day: 10_000 - MAX_REPORTS + index,
      cats: fed,
      fed,
      reputation: 20,
    });
  });
  for (const cat of cats) {
    cat.fedToday = true;
    state.schedule.needs[cat.id] = { meal: { tick: state.tick, itemId: 'prey/1' } };
  }
  state.schedule.daily = openLedger(full, 20);
  state.schedule.daily.incoming.player = fed;
  state.schedule.daily.eaten.clan = fed;
  state.schedule.due = fill(512, (i) => ({
    id: `job/${i + 1}`,
    atTick: state.tick + i,
    kind: 'meal' as const,
    owner: 'thunder',
    priority: 0,
  }));
  return state;
}

describe('SAVE-01 envelope', () => {
  it('returns every field with an independently checked digest', async () => {
    const state = largestGame();
    const bytes = await encode(state);
    const decoded = await codec.decode(bytes, 'file');
    expect(decoded).toMatchObject({ ok: true, envelope: { payload: state, reason: 'creation' } });
    const { payload, sha256 } = toObject(bytes);
    expect(payload).toEqual(state);
    expect(sha256).toBe(createHash('sha256').update(canonicalize(payload)).digest('hex'));
    expect(bytes.byteLength).toBeLessThan(MAX_SAVE_BYTES);
  });

  it('accepts reordered and indented files', async () => {
    const { payload, ...rest } = toObject(await encode());
    const text = JSON.stringify({ payload, ...rest }, null, 2);
    expect(await codec.decode(encodeText(text), 'file')).toMatchObject({ ok: true });
  });

  it('refuses to write an invalid game', async () => {
    const payload = sliceGame();
    payload.player.hp = 101;
    const result = await codec.encode({ slotId: '1', parentSaveId: null, payload });
    expect(result).toMatchObject({ ok: false, problem: 'invalidState' });
  });

  it('writes nothing that it would refuse as a file', async () => {
    // Everything left of the tenth tile stands in an obstacle, and there is no way out of row 5.
    const strict = codecFixture({
      settle: (state) => {
        const { x, y } = state.player.pos;
        if (y === 5) return { state, corrections: [], problems: ['player.pos: no legal point'] };
        if (x >= 10) return { state, corrections: [], problems: [] };
        const player = { ...state.player, pos: { ...state.player.pos, x: 10 } };
        return { state: { ...state, player }, corrections: ['player.pos'], problems: [] };
      },
    });
    const payload = sliceGame();
    payload.player.pos = { zone: 'camp', x: 3, y: 20 };
    const moved = await strict.encode({ slotId: '1', parentSaveId: null, payload });
    if (!moved.ok) throw new Error('refused');
    expect(moved.envelope.payload.player.pos).toEqual({ zone: 'camp', x: 10, y: 20 });
    expect(payload.player.pos.x).toBe(3);
    expect(await strict.decode(moved.bytes, 'file')).toMatchObject({ ok: true, corrections: [] });

    payload.player.pos.y = 5;
    expect(await strict.encode({ slotId: '1', parentSaveId: null, payload })).toMatchObject({
      ok: false,
      problem: 'invalidState',
    });
  });
});

describe('SAVE-02 damaged files', () => {
  it('checks the size before parsing', async () => {
    const bytes = await encode();
    const padded = new Uint8Array(MAX_SAVE_BYTES).fill(0x20);
    padded.set(bytes);
    expect(await codec.decode(padded, 'file')).toMatchObject({ ok: true });
    const tooLarge = new Uint8Array(MAX_SAVE_BYTES + 1);
    expect(await codec.decode(tooLarge, 'file')).toMatchObject({ problem: 'tooLarge' });
  });

  it.each<[string, Record<string, unknown>]>([
    ['malformed', { extra: 1 }],
    ['malformed', { reason: 'other' }],
    ['malformed', { createdAt: '2026-02-30T00:00:00.000Z' }],
    ['malformed', { createdAt: '2026-01-01T00:00:00+01:00' }],
    ['malformed', { slotId: '4' }],
    ['malformed', { saveId: '../x' }],
    ['malformed', { schemaVersion: 0 }],
    ['malformed', { schemaVersion: '2' }],
    ['malformed', { payload: [] }],
    ['newerSchema', { schemaVersion: 2, extra: 1 }],
    ['badChecksum', { sha256: '0'.repeat(64) }],
    ['invalidState', { reason: 'manual' }],
  ])('reports %s for %j', async (problem, change) => {
    const envelope = { ...toObject(await encode()), ...change };
    expect(await codec.decode(encodeText(JSON.stringify(envelope)), 'file')).toMatchObject({
      problem,
    });
  });

  it('names only the first of countless problems', async () => {
    const envelope = toObject(await encode());
    const extra = Object.fromEntries(Array.from({ length: 200_000 }, (_, at) => [`x${at}`, 1]));
    const read = await codec.decode(encodeText(JSON.stringify({ ...envelope, ...extra })), 'file');
    if (read.ok) throw new Error('accepted');
    expect(read.problem).toBe('malformed');
    expect(read.details.length).toBeLessThan(50);
  });

  it('reports invalid text encoding and truncated files', async () => {
    const bytes = await encode();
    expect(await codec.decode(bytes.slice(0, -5), 'file')).toMatchObject({ problem: 'malformed' });
    expect(await codec.decode(Uint8Array.of(0x22, 0xff, 0x22), 'file')).toMatchObject({
      problem: 'malformed',
    });
  });

  it.each<[string, (state: GameState) => void]>([
    ['duplicate ID', (state) => state.freshKill.push(...state.freshKill.slice(0, 1))],
    ['dangling ID', (state) => (state.world.nextId = 1)],
    ['unknown NPC', (state) => (state.npcs['ghost'] = {} as never)],
    ['rank', (state) => (state.player.rank = 'warrior')],
    ['position', (state) => (state.player.pos.x = 95.5)],
    ['time', (state) => (state.day = 2)],
    ['reason order', (state) => (state.checkpoint.reasons = ['manual', 'creation'])],
    ['newer catalog', (state) => (state.checkpoint.catalogVersion += 1)],
  ])('rejects a correctly signed game with a bad %s', async (_, change) => {
    const bytes = await resign(await encode(), change);
    expect(await codec.decode(bytes, 'file')).toMatchObject({ problem: 'invalidState' });
  });
});

describe('SAVE-04 migration', () => {
  it('needs consent, then fills the missing address with neutral', async () => {
    const old = await legacySave();
    expect(await legacyCodec().decode(old, 'file')).toMatchObject({ problem: 'olderSchema' });
    const migrated = await legacyCodec().migrate(old, 'file');
    expect(migrated).toMatchObject({
      ok: true,
      envelope: {
        schemaVersion: 3,
        payload: { version: 3, player: { address: 'neutral' }, settings: { combatAssist: false } },
      },
    });
    if (!migrated.ok) return;
    const again = encodeText(JSON.stringify(migrated.envelope));
    expect(await legacyCodec().decode(again, 'file')).toMatchObject({ ok: true });
    expect(await legacyCodec().migrate(again, 'file')).toMatchObject({ ok: false });
  });

  it.each(['invalid', 'throws'] as const)('fails as a whole when step two %s', async (kind) => {
    const result = await legacyCodec(kind).migrate(await legacySave(), 'file');
    expect(result).toMatchObject({ ok: false, problem: 'invalidState' });
  });
});
