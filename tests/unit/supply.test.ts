import { describe, expect, it } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import { checkState } from '../../src/game/core/check-state.ts';
import { calendarAt, SEASONS, tickAt } from '../../src/game/core/clock.ts';
import type { FactDraft } from '../../src/game/core/commands.ts';
import { portionsOf } from '../../src/game/core/ledger.ts';
import type { GameState, NpcState, Weather } from '../../src/game/core/state.ts';
import { MAX_REPORTS, WEATHERS, ZONE_IDS } from '../../src/game/core/state.ts';
import { createBoundary } from '../../src/game/systems/calendar.ts';
import { mealOrder } from '../../src/game/systems/clan.ts';
import { hunterOrder, huntingGrounds } from '../../src/game/systems/hunters.ts';
import { createSupply, openDay } from '../../src/game/systems/supply.ts';
import { calendarIntervals } from '../../src/game/world/calendar.ts';
import { preyWeight } from '../../src/game/world/species.ts';
import { caught, freeGame, rulesForState, sliceGame, stock } from '../fixtures/game.ts';

const handle = createBoundary(createSupply(balance, content));

/** Runs every calendar check up to this moment, as live play and rest do. */
function until(from: GameState, day: number, minute: number) {
  let state = from;
  const facts: FactDraft[] = [];
  for (const { end, boundary } of calendarIntervals(from.tick, tickAt(day, minute))) {
    state = { ...state, tick: end, ...calendarAt(end) };
    const change = boundary && handle(state, boundary);
    state = { ...state, ...change?.patch };
    facts.push(...(change?.facts ?? []));
  }
  return { state, facts };
}
/** The morning of this day right after dawn, with that many mice in the pile. */
function morning(day: number, portions = 0, change: (state: GameState) => void = () => {}) {
  const state = freeGame(day, 360);
  stock(state, portions);
  change(state);
  Object.assign(state.schedule, openDay(state, day, balance, content));
  return state;
}
const cat = (state: GameState, id: string): NpcState => {
  const found = state.npcs[id];
  if (!found) throw new Error(`no cat ${id}`);
  return found;
};
const fedCats = ({ npcs }: GameState) =>
  Object.values(npcs)
    .filter(({ fedToday }) => fedToday)
    .map(({ id }) => id)
    .sort();
const valid = (state: GameState) => {
  const result = checkState(structuredClone(state), rulesForState);
  return result.ok ? [] : result.problems;
};

const IN_NEED = ['elder1', 'elder2', 'kit1', 'kit2', 'queen'];

describe('FOOD-02 meals of the clan', () => {
  it('feeds the five in need at noon, everybody else in the evening and nobody twice', () => {
    const noon = until(morning(6, 20), 6, 720);
    expect(fedCats(noon.state)).toEqual(IN_NEED);
    expect(portionsOf(noon.state.freshKill)).toBe(20 + 7 - 5);
    const evening = until(noon.state, 6, 1080);
    expect(fedCats(evening.state)).toHaveLength(16);
    expect(portionsOf(evening.state.freshKill)).toBe(20 + 13 - 16);
    const meals = [...noon.facts, ...evening.facts].filter(({ type }) => type === 'fed');
    expect(new Set(meals.map(({ actor }) => actor)).size).toBe(16);
    expect(meals).toHaveLength(16);
    expect(evening.state.schedule.needs['kit1']).toEqual({
      meal: { tick: tickAt(6, 720), itemId: expect.stringMatching(/^prey\//) as string },
    });
    expect(evening.state.schedule.daily).toMatchObject({
      opening: 20,
      incoming: { npc: 13, player: 0, grant: 0 },
      eaten: { clan: 16, player: 0 },
      direct: { clan: 0 },
    });
    expect(valid(evening.state)).toEqual([]);
  });

  it('matches the control day of the plan: 20 + 17 + 1 − 16 − 1 = 21', () => {
    const state = sliceGame();
    // The player brings one mouse and eats one portion on the first day.
    state.freshKill.push(caught(state));
    state.schedule.daily.incoming.player = 1;
    const { state: evening } = until(state, 1, 1080);
    expect(evening.schedule.daily.incoming).toMatchObject({ player: 1, npc: 17 });
    expect(portionsOf(evening.freshKill) - 1).toBe(21);
  });

  it('takes the oldest piece first and leaves what is left of a bigger one in place', () => {
    const state = morning(6, 0, (next) => {
      const old = { caughtAtTick: tickAt(5, 600), spoilAtTick: tickAt(7, 360) };
      next.freshKill = [caught(next, 'rabbit'), caught(next, 'rabbit', old), caught(next)];
    });
    for (const duty of state.schedule.departures) cat(state, duty.npc).injury = 'wounded';
    // Injured hunters stay home and eat at noon as well.
    const { state: noon } = until(state, 6, 720);
    const [young, , ...none] = noon.freshKill;
    expect(none).toEqual([]);
    expect(portionsOf(noon.freshKill)).toBe(0);
    expect(young).toBeUndefined();
    expect(fedCats(noon)).toEqual([...IN_NEED, 'amber', 'birch'].sort());
  });

  it('serves those in need who went hungry at noon before all others in the evening', () => {
    const state = morning(6, 3, (next) => {
      for (const id of ['birch', 'reed']) cat(next, id).binding = { kind: 'event', id: 'away' };
      cat(next, 'leader').injury = 'bruised';
    });
    const noon = until(state, 6, 720);
    expect(fedCats(noon.state)).toEqual(['elder1', 'elder2', 'kit1']);
    const evening = until(noon.state, 6, 1080);
    // Six portions: two still in need, the injured one, then by need and ID.
    expect(fedCats(evening.state)).toEqual(
      [
        'elder1',
        'elder2',
        'kit1',
        'kit2',
        'queen',
        'leader',
        'amber',
        'apprentice1',
        'apprentice2',
      ].sort(),
    );
    expect(evening.state.freshKill).toEqual([]);
    expect(valid(evening.state)).toEqual([]);
  });

  it('lets the worst fed of a group eat first, so a shortage never hits the same cats', () => {
    const state = morning(6, 7, (next) => {
      for (const { id } of content.npcs) {
        cat(next, id).nourishment = 3;
        if (id === 'thorn' || id === 'reed') cat(next, id).nourishment = 1;
      }
      for (const id of ['birch', 'reed', 'amber'])
        cat(next, id).binding = { kind: 'event', id: 'x' };
    });
    const { state: evening } = until(state, 6, 1080);
    expect(fedCats(evening)).toEqual([...IN_NEED, 'reed', 'thorn'].sort());
  });

  it('puts those the clan cares for first, then the injured, then the others', () => {
    const { npcs } = morning(6);
    for (const { id } of content.npcs) {
      const other = npcs[id];
      if (other) other.nourishment = 3;
    }
    const change = (id: string, changes: Partial<NpcState>) =>
      Object.assign(npcs[id] ?? {}, changes);
    // Even a wounded kit stays among the young, and a well fed one waits for a hungry one.
    change('kit2', { injury: 'wounded', nourishment: 2 });
    change('elder2', { nourishment: 1 });
    change('thorn', { injury: 'bruised', nourishment: 2 });
    change('ash', { injury: 'wounded' });
    change('reed', { nourishment: 0 });
    const order = mealOrder(Object.values(npcs)).map(({ id }) => id);
    expect(order).toEqual([
      ...['elder2', 'kit2', 'elder1', 'kit1', 'queen'],
      ...['thorn', 'ash'],
      ...['reed', 'amber', 'apprentice1', 'apprentice2', 'birch', 'deputy', 'fern'],
      ...['healer', 'leader'],
    ]);
  });

  it('never feeds a cat again that already got its portion by hand', () => {
    const state = morning(6, 20);
    cat(state, 'kit1').fedToday = true;
    state.schedule.needs['kit1'] = { meal: { tick: state.tick, itemId: 'prey/1' } };
    state.schedule.daily.direct.clan = 1;
    const { state: evening, facts } = until(state, 6, 1080);
    expect(facts.filter(({ type, actor }) => type === 'fed' && actor === 'kit1')).toEqual([]);
    expect(evening.schedule.daily).toMatchObject({ eaten: { clan: 15 }, direct: { clan: 1 } });
    expect(valid(evening)).toEqual([]);
  });

  it('counts missed meals at the end of the day between 0 and 3', () => {
    const state = morning(6, 0, (next) => {
      for (const { id } of content.npcs) cat(next, id).binding = { kind: 'event', id: 'away' };
      cat(next, 'kit1').nourishment = 0;
      cat(next, 'kit2').nourishment = 1;
      cat(next, 'leader').nourishment = 0;
      stock(next, 1);
    });
    const { state: next } = until(state, 7, 360);
    // By need: the hungriest kit got the only portion.
    expect(cat(next, 'kit1').nourishment).toBe(1);
    expect(cat(next, 'kit2').nourishment).toBe(0);
    expect(cat(next, 'leader').nourishment).toBe(0);
    expect(cat(next, 'queen').nourishment).toBe(2);
    // Three is as good as it gets.
    const { state: full } = until(morning(6, 20), 9, 360);
    expect(Object.values(full.npcs).every(({ nourishment }) => nourishment === 3)).toBe(true);
  });
});

describe('the end of a day', () => {
  it('files the day with waste, meals and reputation and opens the next account', () => {
    const state = morning(6, 0, (next) => {
      const old = { caughtAtTick: tickAt(5, 600), spoilAtTick: tickAt(7, 360) };
      next.freshKill = Array.from({ length: 30 }, () => caught(next, 'mouse', old));
      next.player.prey = [caught(next, 'squirrel', old), caught(next)];
      next.world.zones.pine.ground = [
        { item: caught(next, 'rabbit', old), pos: { zone: 'pine', x: 9.5, y: 9.5 } },
      ];
    });
    state.player.reputation = 24;
    state.schedule.daily.reputation = 20;
    state.player.skills.hunt = { xp: 30, earnedToday: 30 };
    Object.assign(cat(state, 'reed'), { talksToday: 3, bondToday: 8 });
    state.schedule.daily.helped = 2;
    const { state: next, facts } = until(state, 7, 360);
    const report = next.chronicle.reports.at(-1);
    expect(next.chronicle.reports).toHaveLength(1);
    expect(report).toEqual({
      day: 6,
      opening: 30,
      incoming: { player: 0, npc: 13, companion: 0, grant: 0, event: 0 },
      eaten: { clan: 16, player: 0 },
      direct: { clan: 0, player: 0 },
      spoiled: { pile: 14, bag: 2, ground: 3 },
      refused: 0,
      closing: 13,
      cats: 16,
      fed: 16,
      reputationChange: 4,
    });
    expect(facts.filter(({ type }) => type === 'preySpoiled')).toMatchObject([
      { payload: { pile: 14, bag: 2, ground: 3 } },
    ]);
    expect(next.player.prey).toHaveLength(1);
    expect(next.schedule.daily).toMatchObject({ opening: 13, reputation: 24, breach: false });
    expect(next.schedule.daily.incoming.npc).toBe(0);
    expect(Object.values(next.schedule.needs).every(({ meal }) => meal === undefined)).toBe(true);
    expect(fedCats(next)).toEqual([]);
    expect(next.player.skills.hunt).toEqual({ xp: 30, earnedToday: 0 });
    expect(cat(next, 'reed')).toMatchObject({ talksToday: 0, bondToday: 0 });
    expect(next.schedule.daily.helped).toBe(0);
    expect(valid(next)).toEqual([]);
  });

  it('keeps the last twenty days', () => {
    const { state } = until(morning(6, 20), 6 + MAX_REPORTS + 3, 360);
    expect(state.chronicle.reports).toHaveLength(MAX_REPORTS);
    expect(state.chronicle.reports[0]?.day).toBe(9);
    expect(state.chronicle.reports.at(-1)?.day).toBe(28);
    expect(valid(state)).toEqual([]);
  });

  it('heals resting cats and lets every hunting ground recover', () => {
    const state = morning(6, 20, (next) => {
      Object.assign(cat(next, 'ash'), { injury: 'wounded', activity: 'recovering' });
      cat(next, 'fern').injury = 'bruised';
      next.world.zones.pine.population = 0.35;
      next.world.zones.sand.population = 0.9;
    });
    const { state: next } = until(state, 7, 360);
    expect(cat(next, 'ash')).toMatchObject({ injury: 'none', activity: 'idle' });
    expect(cat(next, 'fern').injury).toBe('bruised');
    expect(next.world.zones.pine.population).toBe(0.6);
    expect(next.world.zones.sand.population).toBe(1);
  });
});

describe('FOOD-04 hunters', () => {
  const returned = (state: GameState) => {
    const { npc } = state.schedule.daily.incoming;
    return npc;
  };

  it('rotate through all six warriors, three each day', () => {
    expect([1, 2, 6, 7].map((day) => hunterOrder(day, content).slice(0, 3))).toEqual([
      ['reed', 'amber', 'fern'],
      ['amber', 'fern', 'ash'],
      ['birch', 'reed', 'amber'],
      ['reed', 'amber', 'fern'],
    ]);
    const days = Array.from({ length: 6 }, (_, day) => hunterOrder(day, content).slice(0, 3));
    for (const { id, role } of content.npcs) {
      expect(days.flat().filter((name) => name === id)).toHaveLength(role === 'warrior' ? 3 : 0);
    }
  });

  it('bring four and three in the morning and six in the afternoon', () => {
    const { state: nine } = until(morning(6), 6, 540);
    expect(nine.schedule.departures).toEqual([
      { npc: 'birch', shift: 'morning', share: 4, departed: true },
      { npc: 'reed', shift: 'morning', share: 3, departed: true },
      { npc: 'amber', shift: 'afternoon', share: 6, departed: false },
    ]);
    expect(returned(nine)).toBe(7);
    expect(returned(until(nine, 6, 960).state)).toBe(13);
    const first = nine.freshKill[0];
    expect(first).toMatchObject({
      source: 'npc',
      actorId: 'birch',
      caughtAtTick: tickAt(6, 540),
      spoilAtTick: tickAt(8, 360),
      rootCatchId: first?.id,
    });
  });

  it('are replaced for the player only before they leave', () => {
    const accompany = (state: GameState, id: string) =>
      (cat(state, id).binding = { kind: 'companion', id: 'player' });
    const early = morning(6);
    accompany(early, 'birch');
    const { state: nine } = until(early, 6, 540);
    // The next free warrior of this day takes exactly this share.
    expect(nine.schedule.departures[0]).toEqual({
      npc: 'fern',
      shift: 'morning',
      share: 4,
      departed: true,
    });
    expect(returned(nine)).toBe(7);
    // Two of them with the player need two different reserves.
    const both = morning(6);
    accompany(both, 'birch');
    accompany(both, 'reed');
    const { state: double } = until(both, 6, 540);
    expect(double.schedule.departures.slice(0, 2)).toMatchObject([
      { npc: 'fern', share: 4 },
      { npc: 'ash', share: 3 },
    ]);
    expect(returned(double)).toBe(7);
    // Leaving with the player after departure changes nothing any more.
    const { state: gone } = until(morning(6), 6, 480);
    accompany(gone, 'reed');
    expect(returned(until(gone, 6, 540).state)).toBe(7);
    // The same holds in the afternoon, before and after 15:00.
    accompany(nine, 'amber');
    const { state: three } = until(nine, 6, 900);
    expect(three.schedule.departures[2]).toMatchObject({ npc: 'ash', share: 6, departed: true });
    expect(returned(until(three, 6, 960).state)).toBe(13);
  });

  it('leave a gap when they are hurt, weak or needed elsewhere, or no reserve is fit', () => {
    const gaps: [string, (state: GameState) => void, number][] = [
      ['injured', (state) => (cat(state, 'birch').injury = 'bruised'), 9],
      ['weak', (state) => (cat(state, 'reed').nourishment = 0), 10],
      ['on a quest', (state) => (cat(state, 'amber').binding = { kind: 'quest', id: 'Q' }), 7],
      [
        'with the player and all reserves unfit',
        (state) => {
          cat(state, 'birch').binding = { kind: 'companion', id: 'player' };
          cat(state, 'fern').injury = 'wounded';
          cat(state, 'ash').nourishment = 0;
          cat(state, 'thorn').binding = { kind: 'event', id: 'E' };
        },
        9,
      ],
    ];
    for (const [, change, expected] of gaps) {
      expect(returned(until(morning(6, 0, change), 6, 960).state)).toBe(expected);
    }
    // Weak means zero. One portion keeps a cat going.
    const poor = morning(6, 0, (state) => (cat(state, 'reed').nourishment = 1));
    expect(returned(until(poor, 6, 960).state)).toBe(13);
  });

  it('bring what weather, season and difficulty allow', () => {
    const day = (number: number, change: (state: GameState) => void = () => {}) =>
      until(morning(number, 0, change), number, 960).state.schedule.daily.incoming.npc;
    const rain = (state: GameState) => (state.weather = 'rain');
    expect(day(6, rain)).toBe(12);
    expect([6, 16, 26, 36].map((number) => day(number))).toEqual([13, 15, 12, 10]);
    expect(day(36, rain)).toBe(9);
    expect(day(6, (state) => (state.settings.difficulty = 'easy'))).toBe(15);
    expect(day(6, (state) => (state.settings.difficulty = 'hard'))).toBe(12);
    // A shift without hunters brings nothing, neither a bonus nor a debt.
    const alone = (state: GameState) => {
      rain(state);
      for (const id of hunterOrder(16, content)) cat(state, id).injury = 'wounded';
    };
    expect(day(16, alone)).toBe(0);
    const lastPortion = (state: GameState) => {
      rain(state);
      cat(state, 'birch').injury = 'wounded';
    };
    expect(day(6, lastPortion)).toBe(2 + 6);
  });

  it('bring more while the training lasts, whatever weather and difficulty say', () => {
    const state = sliceGame();
    state.weather = 'rain';
    state.settings.difficulty = 'hard';
    expect(until(state, 1, 960).state.schedule.daily.incoming.npc).toBe(9 + 8);
    // An absent hunter costs the share here as well.
    const missing = sliceGame();
    cat(missing, 'amber').injury = 'wounded';
    expect(until(missing, 1, 960).state.schedule.daily.incoming.npc).toBe(5 + 8);
  });

  it('take both grounds of the day in halves and never below the minimum', () => {
    expect([4, 5, 6, 7].map((day) => huntingGrounds(day, content))).toEqual([
      ['sand', 'oak'],
      ['oak', 'creek'],
      ['creek', 'pine'],
      ['pine', 'sand'],
    ]);
    const { state: nine } = until(morning(6), 6, 540);
    const { zones } = nine.world;
    expect([zones.creek.population, zones.pine.population]).toEqual([0.94, 0.955]);
    expect([zones.sand.population, zones.oak.population]).toEqual([1, 1]);
    const poor = morning(6, 0, (state) => (state.world.zones.creek.population = 0.36));
    expect(until(poor, 6, 540).state.world.zones.creek.population).toBe(0.35);
  });

  it('bring only what the pile can hold and count the rest', () => {
    const { state: nine } = until(morning(6, 38), 6, 540);
    expect(portionsOf(nine.freshKill)).toBe(40);
    expect(nine.schedule.daily).toMatchObject({ incoming: { npc: 2 }, refused: 5 });
    // Only what was really caught is missing in the forest.
    expect(nine.world.zones.creek.population).toBe(0.985);
    const full = until(morning(6, 40), 6, 540);
    expect(full.state.schedule.daily).toMatchObject({ incoming: { npc: 0 }, refused: 7 });
    expect(full.facts).toEqual([]);
    expect(valid(full.state)).toEqual([]);
  });

  it('find small prey that is about in every own ground, season and weather', () => {
    const own = [...new Set([0, 1, 2, 3].flatMap((day) => huntingGrounds(day, content)))];
    expect(own).toEqual(['sand', 'oak', 'creek', 'pine']);
    for (const season of SEASONS) {
      for (const weather of WEATHERS) {
        for (const minuteOfDay of [540, 570, 960]) {
          for (const zone of own) {
            const outdoors = { season, weather, minuteOfDay };
            const small = content.prey.filter(
              (def) => def.portions === 1 && preyWeight(def, zone, outdoors, balance.spawns) > 0,
            );
            expect(small.length, `${zone} ${season} ${weather} ${minuteOfDay}`).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it('bring only animals that live there and are about', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const weather: Weather = seed % 2 ? 'snow' : 'clear';
      const state = morning(36, 0, (next) => {
        next.rng.npc = seed * 7919;
        next.weather = weather;
      });
      const { state: nine } = until(state, 36, 540);
      for (const { kind } of nine.freshKill) {
        seen.add(kind);
        const def = content.prey.find(({ id }) => id === kind);
        if (!def) throw new Error('unknown prey');
        const outdoors = { season: 'leafbare' as const, weather, minuteOfDay: 540 };
        const legal = huntingGrounds(36, content).some(
          (zone) => preyWeight(def, zone, outdoors, balance.spawns) > 0,
        );
        expect(legal, `${kind} in ${weather}`).toBe(true);
      }
    }
    expect(seen.size).toBeGreaterThan(2);
    expect(seen.has('frog')).toBe(false);
  });
});

describe('FOOD-04 emergency hunt', () => {
  /** The evening before, with this many unfed cats, portions and badly fed cats. */
  const dawnAfter = (
    missed: number,
    pile: number,
    poor = 0,
    { last, nourishment = 0 }: { last?: number; nourishment?: number } = {},
  ) => {
    const state = morning(9, pile, (next) => {
      for (const id of ['birch', 'reed', 'amber', 'fern', 'ash', 'thorn']) {
        cat(next, id).binding = { kind: 'event', id: 'away' };
      }
    });
    state.tick = tickAt(9, 1200);
    Object.assign(state, calendarAt(state.tick));
    content.npcs.forEach(({ id }, index) => {
      if (index < missed) return;
      cat(state, id).fedToday = true;
      state.schedule.needs[id] = { meal: { tick: state.tick, itemId: 'prey/1' } };
    });
    // They have eaten today, so each gains a point at dawn.
    content.npcs.slice(-poor || 16).forEach(({ id }) => (cat(state, id).nourishment = nourishment));
    if (last !== undefined) state.schedule.emergencyDay = last;
    return until(state, 10, 360);
  };

  it.each([
    ['four missed meals', 4, 20, 0, false],
    ['five missed meals', 5, 20, 0, true],
    ['two portions and three poorly fed cats', 0, 2, 3, true],
    ['three portions', 0, 3, 3, false],
    ['two poorly fed cats', 0, 2, 2, false],
  ])('after %s', (_, missed, pile, poor, expected) => {
    const { state, facts } = dawnAfter(missed, pile, poor);
    expect(state.schedule.emergencyDay).toBe(expected ? 10 : undefined);
    expect(facts.filter(({ type }) => type === 'emergencyStarted')).toHaveLength(Number(expected));
    const { state: later } = until(state, 10, 570);
    expect(later.schedule.daily.incoming.grant).toBe(expected ? 6 : 0);
    expect(later.schedule.daily.incoming.player).toBe(0);
  });

  it('counts as poorly fed whoever has one point at dawn, not two', () => {
    const called = (nourishment: number) =>
      dawnAfter(0, 0, 3, { nourishment }).state.schedule.emergencyDay;
    expect(called(0)).toBe(10);
    expect(called(1)).toBeUndefined();
  });

  it.each([
    [8, false],
    [7, true],
  ])('waits three days: last on day %i', (last, expected) => {
    const { state } = dawnAfter(16, 0, 0, { last });
    expect(state.schedule.emergencyDay).toBe(expected ? 10 : last);
    expect(until(state, 10, 570).state.schedule.daily.incoming.grant).toBe(expected ? 6 : 0);
  });

  it('brings its six portions once, within the room of the pile and without any player credit', () => {
    const state = morning(6, 37);
    state.schedule.emergencyDay = 6;
    state.tick = tickAt(6, 560);
    Object.assign(state, calendarAt(state.tick));
    const { state: later, facts } = until(state, 6, 660);
    expect(portionsOf(later.freshKill)).toBe(40);
    expect(later.schedule.daily).toMatchObject({ incoming: { grant: 3, player: 0 }, refused: 3 });
    expect(facts).toMatchObject([{ type: 'stockChanged', payload: { cause: 'emergency' } }]);
    expect(later.freshKill.at(-1)).toMatchObject({ source: 'grant', actorId: 'leader' });
    expect(later.world.zones.creek.population).toBeLessThan(1);
    expect(ZONE_IDS.every((zone) => later.world.zones[zone].population >= 0.35)).toBe(true);
  });
});

describe('hints', () => {
  const hints = (facts: readonly FactDraft[]) =>
    facts.flatMap((fact) => (fact.type === 'supplyLow' ? [fact.payload] : []));

  it('name a low pile after the evening meal and a poor forecast at any meal', () => {
    expect(hints(until(morning(6, 20), 6, 1080).facts)).toEqual([]);
    // 18 + 13 − 16 leaves 15.
    expect(hints(until(morning(6, 18), 6, 1080).facts)).toEqual([{ stock: 15, forecast: 17 }]);
    // One more is enough for tomorrow.
    expect(hints(until(morning(6, 19), 6, 1080).facts)).toEqual([]);
    const alone = morning(6, 10, (state) => (cat(state, 'amber').injury = 'wounded'));
    expect(hints(until(alone, 6, 720).facts)).toEqual([{ stock: 11, forecast: 1 }]);
    // At noon only the forecast counts: 12 + 6 − 11 leaves seven, and that will do.
    expect(hints(until(morning(6, 10), 6, 720).facts)).toEqual([]);
    expect(hints(until(morning(6, 9), 6, 720).facts)).toEqual([{ stock: 11, forecast: 6 }]);
  });
});
