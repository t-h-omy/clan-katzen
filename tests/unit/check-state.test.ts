import { describe, expect, it } from 'vitest';
import { checkState } from '../../src/game/core/check-state.ts';
import { TICKS_PER_DAY } from '../../src/game/core/clock.ts';
import { openLedger } from '../../src/game/core/ledger.ts';
import type { DailyReport, GameState, HerbItem } from '../../src/game/core/state.ts';
import { caught, freeGame, rulesForState, sliceGame, stock } from '../fixtures/game.ts';

const problemsOf = (state: GameState) => {
  const result = checkState(state, rulesForState);
  return result.ok ? [] : result.problems;
};
const problemsAfter = (change: (state: GameState) => void) => {
  const state = sliceGame();
  change(state);
  return problemsOf(state);
};

describe('checkState', () => {
  it('accepts a new game, also after a JSON round trip', () => {
    const state = sliceGame();
    expect(checkState(state, rulesForState)).toEqual({ ok: true, state });
    const parsed: unknown = JSON.parse(JSON.stringify(state));
    expect(checkState(parsed, rulesForState)).toEqual({ ok: true, state });
  });

  it('starts with 14 pieces and 20 portions', () => {
    const { freshKill } = sliceGame();
    expect(freshKill).toHaveLength(14);
    expect(freshKill.reduce((sum, { remainingPortions }) => sum + remainingPortions, 0)).toBe(20);
  });

  it.each<[string, (state: GameState) => void, string]>([
    ['not a number', (s) => void (s.player.hp = Number.NaN), 'state.player.hp'],
    ['unknown field', (s) => void Object.assign(s.player, { hat: 1 }), 'state.player.hat'],
    ['missing field', (s) => void Reflect.deleteProperty(s, 'weather'), 'state.weather'],
    ['unknown option', (s) => void Object.assign(s, { weather: 'hail' }), 'state.weather'],
    ['zero seed', (s) => void (s.rng.prey = 0), 'state.rng.prey'],
    ['wrong day', (s) => void (s.day = 2), 'day'],
    [
      'outside counter in camp',
      (s) => void (s.world.outsideSinceStep = 0),
      'world.outsideSinceStep',
    ],
    [
      'outside counter in the future',
      (s) => {
        s.player.pos.zone = 'sand';
        s.world.outsideSinceStep = 1;
      },
      'world.outsideSinceStep',
    ],
    ['name and rank', (s) => void (s.player.rank = 'warrior'), 'player.currentName'],
    ['out of zone', (s) => void (s.player.pos.x = 60), 'player.pos'],
    ['reused ID', (s) => void s.player.prey.push(...s.freshKill.slice(0, 1)), 'freshKill.0'],
    [
      'place found twice',
      (s) => void s.world.discoveries.push('highRock', 'highRock'),
      'world.discoveries',
    ],
    ['unknown place', (s) => void s.world.discoveries.push('moon'), 'world.discoveries'],
    ['future ID', (s) => void (s.world.nextId = 3), 'freshKill.2'],
    [
      'too many portions',
      (s) => {
        const [first] = s.freshKill;
        if (first) first.remainingPortions = 2;
      },
      'freshKill.0',
    ],
    [
      'unknown quest',
      (s) => {
        s.quests['X'] = {
          id: 'X',
          defId: 'X',
          status: 'active',
          stepIndex: 0,
          objectives: {},
          bindings: {},
          choices: {},
          processedEventIds: [],
        };
      },
      'quests.X',
    ],
  ])('rejects %s', (_, change, path) => {
    const problems = problemsAfter(change);
    expect(problems.some((problem) => problem.startsWith(`${path}: `))).toBe(true);
  });

  it.each([null, [], 'x', {}])('rejects %j without throwing', (value) => {
    expect(checkState(value, rulesForState).ok).toBe(false);
  });
});

describe('checkState on food', () => {
  /** Day six at 13:00 with twelve mice in the pile. The queen has eaten one of them. */
  function fedGame(): GameState {
    const state = freeGame(6, 13 * 60);
    stock(state, 12);
    const meal = state.freshKill.pop();
    const queen = state.npcs['queen'];
    if (!meal || !queen) throw new Error('fixture incomplete');
    queen.fedToday = true;
    state.schedule.needs['queen'] = { meal: { tick: state.tick - 750, itemId: meal.id } };
    state.schedule.daily.eaten.clan = 1;
    return state;
  }
  const report = (day: number, changes: Partial<DailyReport> = {}): DailyReport => {
    const { opening, incoming, eaten, direct, spoiled, refused } = openLedger(12, 0);
    const account = { opening, incoming, eaten, direct, spoiled, refused };
    return { ...account, day, closing: 12, cats: 16, fed: 0, reputationChange: 0, ...changes };
  };
  const herb = (state: GameState, changes: Partial<HerbItem> = {}): HerbItem => {
    const { id } = caught(state);
    return { id, kind: 'marigold', spotId: 'marigold1', gatheredTick: state.tick, ...changes };
  };

  it('accepts a day with a meal, a report, prey on the ground and picked herbs', () => {
    const state = fedGame();
    const pos = { zone: 'creek', x: 10, y: 10 } as const;
    state.world.zones.creek.ground.push({ item: caught(state), pos });
    state.world.zones.creek.spots.push({ id: 'marigold1', readyDay: 8 });
    state.player.herbs.push(herb(state));
    state.chronicle.reports.push(report(3), report(5));
    state.schedule.emergencyDay = 6;
    state.schedule.lastRationDay = 6;
    expect(problemsOf(state)).toEqual([]);
  });

  it.each<[string, (state: GameState) => void, string]>([
    ['a missing cat', (s) => void Reflect.deleteProperty(s.npcs, 'queen'), 'npcs.queen: missing'],
    [
      'a cat of a foreign clan',
      (s) => void Object.assign(s.npcs['birch'] ?? {}, { clan: 'river' }),
      'npcs.birch: wrong role or clan',
    ],
    [
      'a cat with another role',
      (s) => void Object.assign(s.npcs['kit1'] ?? {}, { role: 'warrior' }),
      'npcs.kit1: wrong role or clan',
    ],
    [
      'a cat without a need',
      (s) => void Reflect.deleteProperty(s.schedule.needs, 'birch'),
      'npcs.birch: incomplete supply',
    ],
    [
      'a cat without nourishment',
      (s) => void Reflect.deleteProperty(s.npcs['birch'] ?? {}, 'nourishment'),
      'npcs.birch: incomplete supply',
    ],
    [
      'a fed cat without a receipt',
      (s) => void (s.schedule.needs['queen'] = {}),
      'npcs.queen: fed without a meal',
    ],
    [
      'a meal of yesterday',
      (s) => {
        const meal = s.schedule.needs['queen']?.meal;
        if (meal) meal.tick = 5 * TICKS_PER_DAY - 1;
      },
      'schedule.needs.queen: meal of another day',
    ],
    [
      'a meal to come',
      (s) => {
        const meal = s.schedule.needs['queen']?.meal;
        if (meal) meal.tick = s.tick + 1;
      },
      'schedule.needs.queen: meal of another day',
    ],
    [
      'a meal that never was prey',
      (s) => {
        const meal = s.schedule.needs['queen']?.meal;
        if (meal) meal.itemId = `prey/${s.world.nextId}`;
      },
      'schedule.needs.queen: meal without prey',
    ],
    [
      'the need of a stranger',
      (s) => void (s.schedule.needs['stranger'] = {}),
      'schedule.needs.stranger: unknown cat',
    ],
    [
      'a hunter who left twice',
      (s) => {
        const duty = { npc: 'birch', shift: 'morning', share: 4, departed: true } as const;
        s.schedule.departures = [duty, { ...duty, shift: 'afternoon' }];
      },
      'schedule.departures: listed twice',
    ],
    [
      'an unknown hunter',
      (s) => {
        s.schedule.departures = [{ npc: 'stranger', shift: 'morning', share: 4, departed: true }];
      },
      'schedule.departures: unknown hunter',
    ],
    ['a vanished piece', (s) => void s.freshKill.pop(), 'schedule.daily: does not match the pile'],
    [
      'a meal nobody booked',
      (s) => {
        s.schedule.daily.eaten.clan = 0;
        s.schedule.daily.eaten.player = 1;
      },
      'schedule.daily: does not match the meals',
    ],
    [
      'an emergency to come',
      (s) => void (s.schedule.emergencyDay = 7),
      'schedule.emergencyDay: in the future',
    ],
    [
      'a ration to come',
      (s) => void (s.schedule.lastRationDay = 7),
      'schedule.lastRationDay: in the future',
    ],
    [
      'the report of today',
      (s) => void s.chronicle.reports.push(report(6)),
      'chronicle.reports.0: out of order',
    ],
    [
      'reports in the wrong order',
      (s) => void s.chronicle.reports.push(report(4), report(4)),
      'chronicle.reports.1: out of order',
    ],
    [
      'a report that does not add up',
      (s) => void s.chronicle.reports.push(report(4, { closing: 11 })),
      'chronicle.reports.0: inconsistent',
    ],
    [
      'a report with more fed cats than meals',
      (s) => void s.chronicle.reports.push(report(4, { fed: 1 })),
      'chronicle.reports.0: inconsistent',
    ],
    [
      'a report that does not lead to today',
      (s) => void s.chronicle.reports.push(report(5, { opening: 9, closing: 9 })),
      'chronicle.reports.0: inconsistent',
    ],
    [
      'spoiled prey in the bag',
      (s) => {
        const early = { caughtAtTick: 0, spoilAtTick: 2 * TICKS_PER_DAY };
        s.player.prey.push(caught(s, 'mouse', early));
      },
      'player.prey.0: already spoiled',
    ],
    [
      'prey of a catch that never was',
      (s) => void s.player.prey.push(caught(s, 'mouse', { rootCatchId: 'mouse' })),
      'player.prey.0: unknown catch',
    ],
    [
      'a wrong spoil time',
      (s) => void s.player.prey.push(caught(s, 'mouse', { spoilAtTick: s.tick + 1 })),
      'player.prey.0: wrong spoil time',
    ],
    [
      'an overfull pile',
      (s) => {
        s.freshKill = Array.from({ length: 14 }, () => caught(s, 'rabbit'));
      },
      'freshKill: over capacity',
    ],
    [
      'prey outside its zone',
      (s) => {
        const pos = { zone: 'camp', x: 95, y: 10 } as const;
        s.world.zones.camp.ground.push({ item: caught(s), pos });
      },
      'world.zones.camp.ground.0: outside its zone',
    ],
    [
      'prey listed under another zone',
      (s) => {
        const pos = { zone: 'camp', x: 10, y: 10 } as const;
        s.world.zones.creek.ground.push({ item: caught(s), pos });
      },
      'world.zones.creek.ground.0: listed under another zone',
    ],
    [
      'a herb from a foreign spot',
      (s) => void s.player.herbs.push(herb(s, { kind: 'juniper' })),
      'player.herbs.0: does not grow there',
    ],
    [
      'a herb gathered tomorrow',
      (s) => void s.player.herbs.push(herb(s, { gatheredTick: s.tick + 1 })),
      'player.herbs.0: gathered in the future',
    ],
    [
      'a spot picked twice',
      (s) => {
        const spot = { id: 'marigold1', readyDay: 8 };
        s.world.zones.creek.spots.push(spot, { ...spot });
      },
      'world.zones.creek.spots: listed twice',
    ],
    [
      'a spot of another zone',
      (s) => void s.world.zones.pine.spots.push({ id: 'marigold1', readyDay: 8 }),
      'world.zones.pine.spots.marigold1: unknown',
    ],
    [
      'an overdue spot',
      (s) => void s.world.zones.creek.spots.push({ id: 'marigold1', readyDay: 6 }),
      'world.zones.creek.spots.marigold1: overdue',
    ],
  ])('rejects %s', (_, change, problem) => {
    const state = fedGame();
    expect(problemsOf(state)).toEqual([]);
    change(state);
    expect(problemsOf(state)).toContain(problem);
  });
});
