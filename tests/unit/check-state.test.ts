import { describe, expect, it } from 'vitest';
import { content } from '../../src/game/content/index.ts';
import { checkState } from '../../src/game/core/check-state.ts';
import { TICKS_PER_DAY } from '../../src/game/core/clock.ts';
import { openLedger } from '../../src/game/core/ledger.ts';
import type {
  DailyReport,
  GameState,
  HerbItem,
  PlayerAction,
  PreyActor,
} from '../../src/game/core/state.ts';
import { MAX_TRAIL } from '../../src/game/core/state.ts';
import { openQuests } from '../../src/game/systems/quests.ts';
import { caught, freeGame, rulesForState, sliceGame, stock } from '../fixtures/game.ts';
import { hunting } from '../fixtures/hunt.ts';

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

describe('checkState on quests, bonds and achievements', () => {
  const lesson = (state: GameState) => {
    const quest = state.quests['T01'];
    if (!quest) throw new Error('no lesson');
    return quest;
  };
  const birch = (state: GameState) => {
    const cat = state.npcs['birch'];
    if (!cat) throw new Error('no mentor');
    return cat;
  };
  const named = () => ({ choices: { 'T01.naming': 'accept' } });
  const places = (value: number) => ({ pile: value, healerDen: value, apprenticeDen: value });
  const PLAYED = { chase: 3, stalk: 1000, pounce: 2 };
  /** The lesson after the play, after the ceremony, before the report and after it. */
  const at = (point: 'played' | 'named' | 'ready' | 'over'): GameState => {
    const state = sliceGame();
    const quest = lesson(state);
    const progress = { ...PLAYED, name: 1, ...places(0) };
    if (point === 'played') {
      return Object.assign(state, {
        quests: { T01: { ...quest, stepIndex: 3, objectives: { ...progress, name: 0 } } },
      });
    }
    const status = point === 'ready' ? 'ready' : 'active';
    const objectives = { ...progress, ...places(point === 'named' ? 0 : 1) };
    state.quests['T01'] = { ...quest, ...named(), status, stepIndex: 4, objectives };
    if (point === 'over') {
      lesson(state).status = 'completed';
      state.tutorial.stage = 'T02';
      delete birch(state).binding;
      Object.assign(state, openQuests(state, content.quests)?.patch);
    }
    return state;
  };

  it('accepts every point of the first lesson', () => {
    for (const point of ['played', 'named', 'ready', 'over'] as const) {
      expect(problemsOf(at(point))).toEqual([]);
    }
    // In the middle of the play.
    for (const [stepIndex, met] of [
      [0, { chase: 2 }],
      [1, { chase: 3, stalk: 950 }],
      [2, { chase: 3, stalk: 1000, pounce: 1 }],
    ] as const) {
      const state = sliceGame();
      Object.assign(lesson(state), { stepIndex });
      Object.assign(lesson(state).objectives, met);
      expect(problemsOf(state)).toEqual([]);
    }
    // A cat that goes straight to its leader leaves the play out.
    const quick = sliceGame();
    Object.assign(lesson(quick), named(), { stepIndex: 4 });
    Object.assign(lesson(quick).objectives, { chase: 1, name: 1 });
    expect(problemsOf(quick)).toEqual([]);
  });

  it('accepts a pinned quest, memories and earned achievements', () => {
    const state = freeGame(6, 12 * 60);
    stock(state, 12);
    state.world.nextId = 90;
    birch(state).memories = [2, 2, 6].map((day, index) => {
      return { day, eventId: `fact/${80 + index}`, result: 'fed', intensity: 4 };
    });
    state.chronicle.achievements = [
      { id: 'A05', day: 1 },
      { id: 'A01', day: 6 },
    ];
    state.schedule.daily.helped = 2;
    Object.assign(birch(state), { bondToday: 8, talksToday: 40 });
    expect(problemsOf(state)).toEqual([]);
    birch(state).memories.reverse();
    expect(problemsOf(state)).toContain('npcs.birch: false memory');
    const pinned = at('ready');
    pinned.world.pinnedQuest = 'T01';
    expect(problemsOf(pinned)).toEqual([]);
  });

  it('knows which quest comes after which', () => {
    const [first] = rulesForState.quests;
    if (!first) throw new Error('no lesson');
    const second = { ...first, id: 'X', requires: ['T01'], binds: {} };
    const rules = { ...rulesForState, quests: [first, second] };
    const problems = (state: GameState) => {
      const result = checkState(state, rules);
      return result.ok ? [] : result.problems;
    };
    const early = at('named');
    const { choices, ...rest } = lesson(sliceGame());
    early.quests['X'] = { ...rest, choices, id: 'X', defId: 'X', bindings: {} };
    expect(problems(early)).toContain('quests.X: begun too early');
    const late = at('over');
    delete late.quests['T02'];
    delete birch(late).binding;
    expect(problems(late)).toContain('quests.X: missing');
    late.quests['X'] = early.quests['X'];
    expect(problems(late)).toEqual([]);
  });

  it.each<[string, GameState, (state: GameState) => void, string]>([
    ['a lesson that never began', at('played'), (s) => void (s.quests = {}), 'quests.T01: missing'],
    [
      'an unknown step',
      at('named'),
      (s) => void (lesson(s).stepIndex = 5),
      'quests.T01: step does not fit the progress',
    ],
    [
      'a step ahead of its progress',
      at('played'),
      (s) => void (lesson(s).stepIndex = 4),
      'quests.T01: step does not fit the progress',
    ],
    [
      'a finished step that stands still',
      at('named'),
      (s) => void (lesson(s).stepIndex = 3),
      'quests.T01: step does not fit the progress',
    ],
    [
      'a report without the work',
      at('ready'),
      (s) => void (lesson(s).objectives['pile'] = 0),
      'quests.T01: step does not fit the progress',
    ],
    [
      'finished work without a report',
      at('ready'),
      (s) => void (lesson(s).status = 'active'),
      'quests.T01: step does not fit the progress',
    ],
    [
      'an end without the work',
      at('over'),
      (s) => void (lesson(s).objectives['healerDen'] = 0),
      'quests.T01: step does not fit the progress',
    ],
    [
      'a play that nobody has finished and nobody has left out',
      at('played'),
      (s) => void (lesson(s).objectives['chase'] = 2),
      'quests.T01: step does not fit the progress',
    ],
    [
      'a jump before its lesson',
      sliceGame(),
      (s) => void (lesson(s).objectives['pounce'] = 1),
      'quests.T01: progress before its step',
    ],
    [
      'more progress than there is to make',
      at('ready'),
      (s) => void (lesson(s).objectives['pile'] = 2),
      'quests.T01: progress on unknown objectives',
    ],
    [
      'work of a step that has not begun',
      at('played'),
      (s) => void (lesson(s).objectives['pile'] = 1),
      'quests.T01: progress before its step',
    ],
    [
      'progress on something else',
      at('played'),
      (s) => void (lesson(s).objectives['fly'] = 1),
      'quests.T01: progress on unknown objectives',
    ],
    [
      'a missing objective',
      at('played'),
      (s) => void Reflect.deleteProperty(lesson(s).objectives, 'pile'),
      'quests.T01: progress on unknown objectives',
    ],
    [
      'a name nobody chose',
      at('named'),
      (s) => void (lesson(s).choices = {}),
      'quests.T01: choices do not fit the progress',
    ],
    [
      'a choice that did not count',
      at('played'),
      (s) => void Object.assign(lesson(s), named()),
      'quests.T01: choices do not fit the progress',
    ],
    [
      'another answer',
      at('named'),
      (s) => void (lesson(s).choices['T01.naming'] = 'later'),
      'quests.T01: choices do not fit the progress',
    ],
    [
      'a fact to come',
      at('played'),
      (s) => void lesson(s).processedEventIds.push(`fact/${s.world.nextId}`),
      'quests.T01: unknown facts',
    ],
    [
      'one fact twice',
      at('played'),
      (s) => void lesson(s).processedEventIds.push('fact/1', 'fact/1'),
      'quests.T01: unknown facts',
    ],
    [
      'a start to come',
      at('played'),
      (s) => void (lesson(s).startedTick = s.tick + 1),
      'quests.T01: started in the future',
    ],
    [
      'a mentor who is not waiting',
      at('ready'),
      (s) => void Reflect.deleteProperty(birch(s), 'binding'),
      'npcs.birch: does not match its quest',
    ],
    [
      'a mentor who still waits',
      at('over'),
      (s) => void (birch(s).binding = { kind: 'quest', id: 'T01' }),
      'npcs.birch: does not match its quest',
    ],
    [
      'another mentor',
      at('ready'),
      (s) => void (lesson(s).bindings = { mentor: 'reed' }),
      'quests.T01: not with the cats it needs',
    ],
    [
      'one cat more than the quest needs',
      at('ready'),
      (s) => {
        lesson(s).bindings['guide'] = 'reed';
        Object.assign(s.npcs['reed'] ?? {}, { binding: { kind: 'quest', id: 'T01' } });
      },
      'quests.T01: not with the cats it needs',
    ],
    [
      'a lesson that failed',
      at('ready'),
      (s) => void (lesson(s).status = 'failed'),
      'quests.T01: cannot be failed',
    ],
    [
      'a lesson before its offer',
      at('ready'),
      (s) => void (lesson(s).status = 'available'),
      'quests.T01: cannot be available',
    ],
    [
      'a lesson for the second time',
      at('over'),
      (s) => void (s.quests['quest/1'] = { ...lesson(s), id: 'quest/1' }),
      'quests.quest/1: repeated',
    ],
    [
      'a lesson that has not begun',
      at('over'),
      (s) => void Reflect.deleteProperty(s.quests, 'T02'),
      'quests.T02: missing',
    ],
    [
      'a guide who has left',
      at('over'),
      (s) => void Reflect.deleteProperty(birch(s), 'binding'),
      'npcs.birch: does not match its quest',
    ],
    [
      'a cat that waits for something every object knows',
      at('played'),
      (s) =>
        void Object.assign(s.npcs['reed'] ?? {}, {
          binding: { kind: 'quest', id: 'constructor' },
        }),
      'npcs.reed: does not match its quest',
    ],
    [
      'half a point of friendship',
      at('played'),
      (s) => void (birch(s).relationship = 35.5),
      'state.npcs.birch.relationship: expected an integer from 0 to 100',
    ],
    [
      'a cat that waits for nothing',
      at('played'),
      (s) => void Object.assign(s.npcs['reed'] ?? {}, { binding: { kind: 'quest', id: 'T09' } }),
      'npcs.reed: does not match its quest',
    ],
    [
      'a cat that its quest does not know',
      at('played'),
      (s) => void Object.assign(s.npcs['reed'] ?? {}, { binding: { kind: 'quest', id: 'T01' } }),
      'npcs.reed: does not match its quest',
    ],
    [
      'training ahead of its lessons',
      at('ready'),
      (s) => void (s.tutorial.stage = 'T02'),
      'tutorial.stage: does not match T01',
    ],
    [
      'training behind its lessons',
      at('over'),
      (s) => void (s.tutorial.stage = 'T01'),
      'tutorial.stage: does not match T01',
    ],
    [
      'the way to a finished quest',
      at('over'),
      (s) => void (s.world.pinnedQuest = 'T01'),
      'world.pinnedQuest: not under way',
    ],
    [
      'a cat that nobody knows',
      at('played'),
      (s) => void Reflect.deleteProperty(birch(s), 'relationship'),
      'npcs.birch: incomplete bond',
    ],
    [
      'a bond that grew too fast',
      at('played'),
      (s) => void (birch(s).bondToday = 9),
      'npcs.birch: bond grew too fast',
    ],
    [
      'a memory of tomorrow',
      at('played'),
      (s) =>
        void birch(s).memories.push({ day: 2, eventId: 'fact/1', result: 'fed', intensity: 4 }),
      'npcs.birch: false memory',
    ],
    [
      'a memory of nothing',
      at('played'),
      (s) =>
        void birch(s).memories.push({ day: 1, eventId: 'fact/999', result: 'fed', intensity: 4 }),
      'npcs.birch: false memory',
    ],
    [
      'too much help',
      at('played'),
      (s) => void (s.schedule.daily.helped = 3),
      'schedule.daily: helped too often',
    ],
    [
      'a lost border',
      at('played'),
      (s) => void Reflect.deleteProperty(s.markers, rulesForState.markers[0]?.id ?? ''),
      `markers.${rulesForState.markers[0]?.id ?? ''}: missing or of another clan`,
    ],
    [
      'an achievement twice',
      at('played'),
      (s) => void s.chronicle.achievements.push({ id: 'A05', day: 1 }, { id: 'A05', day: 1 }),
      'chronicle.achievements: listed twice',
    ],
    [
      'an unknown achievement',
      at('played'),
      (s) => void s.chronicle.achievements.push({ id: 'A99', day: 1 }),
      'chronicle.achievements: unknown A99',
    ],
    [
      'an achievement of tomorrow',
      at('played'),
      (s) => void s.chronicle.achievements.push({ id: 'A05', day: 2 }),
      'chronicle.achievements: out of order',
    ],
  ])('rejects %s', (_, state, change, problem) => {
    expect(problemsOf(state)).toEqual([]);
    change(state);
    expect(problemsOf(state)).toContain(problem);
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

describe('checkState on the hunt', () => {
  const mouseOf = (s: GameState): PreyActor => {
    const [mouse] = s.world.zones.sand.prey;
    if (!mouse) throw new Error('no mouse');
    return mouse;
  };
  const pounce = (s: GameState, startStep: number): PlayerAction => {
    const { x, y } = s.player.pos;
    const direction = { x: -1, y: 0 };
    return { kind: 'pounce', id: 'attack/1', startStep, from: { x, y }, direction, length: 1.5 };
  };
  const tooLate = (s: GameState) => s.world.activeStep + 1201;
  /** After half a minute of play, so that something can lie in the past. */
  const atWork = (change: (s: GameState) => void = () => undefined) =>
    hunting(2, (s) => {
      Object.assign(s.world, { activeStep: 600, playedTime: 30_000 });
      mouseOf(s).untilStep = 640;
      change(s);
    });

  it('accepts the middle of a hunt', () => {
    const state = atWork((s) => {
      const { activeStep } = s.world;
      const { x, y } = mouseOf(s).pos;
      mouseOf(s).trail = [
        { x: x - 1, y, step: activeStep - 20 },
        { x, y, step: activeStep },
      ];
      s.player.species = ['mouse'];
      s.player.scent = { isOn: true, step: activeStep + 160, hasFound: true };
      s.player.drinkAtStep = activeStep + 1200;
      s.player.action = pounce(s, activeStep - 11);
    });
    expect(problemsOf(state)).toEqual([]);
  });

  it.each<[string, (state: GameState) => void, string]>([
    [
      'prey in the camp',
      (s) => {
        const mouse = { ...mouseOf(s), pos: { zone: 'camp', x: 20.5, y: 20.5 } as const };
        s.world.zones.sand.prey = [];
        s.world.zones.camp.prey = [mouse];
      },
      'world.zones.camp.prey.0: no prey lives here',
    ],
    [
      'prey beyond the edge of the map',
      (s) => void (mouseOf(s).pos = { zone: 'sand', x: 65, y: 20 }),
      'world.zones.sand.prey.0: outside its zone',
    ],
    [
      'prey listed under another zone',
      (s) => void (mouseOf(s).pos = { zone: 'oak', x: 20, y: 20 }),
      'world.zones.sand.prey.0: listed under another zone',
    ],
    [
      'the prey of an unknown quest',
      (s) => void (mouseOf(s).quest = 'T99'),
      'world.zones.sand.prey.0: unknown quest',
    ],
    [
      'prey that never moves again',
      (s) => void (mouseOf(s).untilStep = tooLate(s)),
      'world.zones.sand.prey.0: waits too long',
    ],
    [
      'two animals with the same number',
      (s) => void s.world.zones.sand.prey.push({ ...mouseOf(s) }),
      'world.zones.sand.prey.1: duplicate ID animal/',
    ],
    [
      'a trail longer than any nose can follow',
      (s) => {
        const point = (step: number) => ({ x: 30, y: 28, step });
        mouseOf(s).trail = Array.from({ length: MAX_TRAIL + 1 }, (_, step) => point(step));
      },
      `world.zones.sand.prey.0.trail: more than ${String(MAX_TRAIL)} entries`,
    ],
    [
      'a trail of tomorrow',
      (s) => void (mouseOf(s).trail = [{ x: 30, y: 28, step: s.world.activeStep + 1 }]),
      'world.zones.sand.prey.0: trail out of order',
    ],
    [
      'a trail in the wrong order',
      (s) => {
        const at = { x: 30, y: 28, step: s.world.activeStep };
        mouseOf(s).trail = [at, { ...at }];
      },
      'world.zones.sand.prey.0: trail out of order',
    ],
    [
      'a kind of prey met twice for the first time',
      (s) => void (s.player.species = ['mouse', 'mouse']),
      'player.species: listed twice',
    ],
    [
      'a jump that should long be over',
      (s) => void (s.player.action = pounce(s, s.world.activeStep - 41)),
      'player.action: not at this moment',
    ],
    [
      'a jump that has not begun',
      (s) => void (s.player.action = pounce(s, s.world.activeStep + 1)),
      'player.action: not at this moment',
    ],
    [
      'a jump across half the map',
      (s) => {
        s.player.action = { ...pounce(s, s.world.activeStep), length: 5.5 } as PlayerAction;
      },
      'player.action.length: ',
    ],
    [
      'a jump without a number of its own',
      (s) => {
        const id = `attack/${s.world.nextId}`;
        s.player.action = { ...pounce(s, s.world.activeStep), id } as PlayerAction;
      },
      'player.action: unallocated ID attack/',
    ],
    [
      'a nose that finds something while it rests',
      (s) => void (s.player.scent = { isOn: false, step: 0, hasFound: true }),
      'player.scent: finds while it rests',
    ],
    [
      'a nose that says it has found nothing',
      (s) => void Object.assign(s.player, { scent: { isOn: true, step: 700, hasFound: false } }),
      'player.scent.hasFound',
    ],
    [
      'a nose that never rests',
      (s) => void (s.player.scent = { isOn: true, step: tooLate(s) }),
      'player.scent: waits too long',
    ],
    [
      'water that never refreshes again',
      (s) => void (s.player.drinkAtStep = tooLate(s)),
      'player.drinkAtStep: waits too long',
    ],
    [
      'a mouse that never comes',
      (s) => void (s.tutorial.preyAtStep = tooLate(s)),
      'tutorial.preyAtStep: waits too long',
    ],
  ])('rejects %s', (_, change, problem) => {
    const state = atWork();
    expect(problemsOf(state)).toEqual([]);
    change(state);
    expect(problemsOf(state).join()).toContain(problem);
  });
});
