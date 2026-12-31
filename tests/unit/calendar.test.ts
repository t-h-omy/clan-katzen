import { describe, expect, it } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import { calendarAt, tickAt, TICKS_PER_DAY } from '../../src/game/core/clock.ts';
import { nextWord } from '../../src/game/core/rng.ts';
import { calendarTasks, createBoundary, createClock } from '../../src/game/systems/calendar.ts';
import { createSession } from '../../src/game/systems/session.ts';
import {
  boundaryAt,
  calendarIntervals,
  daylight,
  TICKS_PER_HOUR,
} from '../../src/game/world/calendar.ts';
import { sliceGame } from '../fixtures/game.ts';
import { codecFixture } from '../fixtures/saves.ts';

const handle = createBoundary(calendarTasks(balance));
const clock = createClock(handle);

function freePlay(tick: number) {
  const state = sliceGame();
  state.tutorial.stage = 'done';
  return { ...state, tick, ...calendarAt(tick) };
}

describe('SIM-02 calendar intervals', () => {
  it.each([tickAt(1, 1200), tickAt(1, 1285), tickAt(1, 0), TICKS_PER_DAY - 1])(
    'holds a K07 tutorial at saved tick %i without rewinding or changing the save',
    async (tick) => {
      const state = { ...sliceGame(), tick, ...calendarAt(tick) };
      const codec = codecFixture();
      const save = await codec.encode({ slotId: '1', parentSaveId: null, payload: state });
      if (!save.ok) throw new Error(save.details.join());
      const loaded = await codec.decode(save.bytes, 'file');
      if (!loaded.ok) throw new Error(loaded.details.join());
      const session = createSession(loaded.envelope.payload, { clock }, 1);
      expect(session.snapshot()).toEqual({
        ...state,
        tutorial: { ...state.tutorial, clockHeld: true },
      });
      expect(session.step()).toMatchObject({
        state: { tick, day: 1, world: { activeStep: 1 }, schedule: state.schedule },
        facts: [],
      });
      expect(loaded.envelope.payload).toEqual(state);
    },
  );

  it('releases a stale hold after the tutorial before the first live tick', () => {
    const state = freePlay(TICKS_PER_DAY - 1);
    state.tutorial.clockHeld = true;
    const resumed = createSession(state, { clock }, 1);
    expect(resumed.snapshot().tutorial.clockHeld).toBe(false);
    expect(resumed.step()).toMatchObject({
      state: { tick: TICKS_PER_DAY, day: 2 },
      facts: [{ type: 'dayOpened', payload: { day: 2 } }],
    });
    expect(state.tutorial.clockHeld).toBe(true);
  });

  it('crosses exactly the same nine hourly boundaries from D9 21:00 to D10 dawn as live ticks', () => {
    const start = tickAt(9, 21 * 60);
    const dawn = tickAt(10, 360);
    const live = createSession(freePlay(start), { clock }, 1);
    const ticks: number[] = [];
    for (let tick = start + 1; tick <= dawn; tick++) {
      const { state, facts } = live.step();
      if (state.schedule.lastBoundary === tick) ticks.push(tick);
      if (tick === dawn)
        expect(facts).toMatchObject([{ type: 'dayOpened', tick, payload: { day: 10 } }]);
    }

    let skipped = freePlay(start);
    const intervals = [...calendarIntervals(start, dawn)];
    expect(ticks).toHaveLength(9);
    expect(intervals.map(({ end }) => end)).toEqual(ticks);
    for (const { end, boundary } of intervals) {
      if (!boundary) throw new Error('Missing hour');
      const state = { ...skipped, tick: end, ...calendarAt(end) };
      skipped = { ...state, ...handle(state, boundary)?.patch };
    }
    const { day, weather, windDirection, rng, schedule } = live.snapshot();
    expect(skipped).toMatchObject({ day, weather, windDirection, rng, schedule });
    expect(skipped.world.activeStep).toBe(0);
    expect(live.snapshot().world.activeStep).toBe(9 * TICKS_PER_HOUR);
    expect(createSession(skipped, { clock }, 2).step().facts).toEqual([]);
  });

  it('splits a two hour nap at every deadline including 09:30 and keeps the partial tail', () => {
    const start = tickAt(4, 8 * 60 + 15);
    const intervals = [...calendarIntervals(start, start + 2 * TICKS_PER_HOUR)];
    expect(intervals.map(({ end }) => calendarAt(end).minuteOfDay)).toEqual([540, 570, 600, 615]);
    expect(intervals.map(({ boundary }) => boundary?.tasks)).toEqual([
      ['supply'],
      ['emergency'],
      [],
      undefined,
    ]);
    expect(intervals.reduce((sum, { start, end }) => sum + end - start, 0)).toBe(1500);
  });

  it('rejects invalid time travel and never replays the left endpoint', () => {
    expect([...calendarIntervals(0, 0)]).toEqual([]);
    expect([...calendarIntervals(18_000, 18_001)]).toEqual([
      { start: 18_000, end: 18_001, boundary: undefined },
    ]);
    expect(() => [...calendarIntervals(-1, 0)]).toThrow(RangeError);
    expect(() => [...calendarIntervals(4, 3)]).toThrow(RangeError);
    expect(() => [...calendarIntervals(0, 2.5)]).toThrow(RangeError);
  });

  it('holds training at 20:00 while action steps continue, even across a reload', () => {
    const evening = tickAt(1, 20 * 60);
    const initial = { ...sliceGame(), tick: evening - 1, ...calendarAt(evening - 1) };
    const live = createSession(initial, { clock }, 1);
    expect(live.step().state.tutorial.clockHeld).toBe(true);
    const resumed = createSession(live.snapshot(), { clock }, 2);
    expect(resumed.step().state).toMatchObject({
      tick: evening,
      schedule: { lastBoundary: evening },
      world: { activeStep: 2, playedTime: 100 },
    });
    const free = createSession(freePlay(evening - 1), { clock }, 3);
    free.step();
    expect(free.step().state.tick).toBe(evening + 1);
  });
});

describe('SIM-03 calendar checks', () => {
  it('runs dawn work in order at tick 18000 and never reopens day one', () => {
    expect(boundaryAt(0)).toBeUndefined();
    const from = tickAt(1, 359);
    const intervals = [...calendarIntervals(from, TICKS_PER_DAY)];
    expect(intervals).toHaveLength(1);
    expect(intervals[0]?.boundary).toEqual({
      tick: 18_000,
      day: 2,
      season: 'newleaf',
      minuteOfDay: 360,
      tasks: [
        'spoilage',
        'deficits',
        'newDay',
        'npcRecovery',
        'weather',
        'needs',
        'offers',
        'supply',
        'meal',
        'notification',
      ],
    });
    expect(boundaryAt(17_999)).toBeUndefined();
    expect(boundaryAt(18_001)).toBeUndefined();
  });

  it.each([10, 20, 30, 40, 50])('keeps the D%i gathering on one day through midnight', (day) => {
    const start = tickAt(day, 21 * 60 + 30);
    const end = tickAt(day, 60);
    const night = [...calendarIntervals(start, end)].map(({ boundary }) => boundary);
    expect(night.map((boundary) => boundary?.day)).toEqual([day, day, day, day]);
    expect(night.map((boundary) => boundary?.tasks)).toEqual([
      ['gatheringOpen'],
      ['gatheringAnnouncement'],
      [],
      ['gatheringClose'],
    ]);
    expect(boundaryAt(tickAt(day - 1, 22 * 60))?.tasks).toEqual([]);
  });

  it('moves dusk earlier only in winter and returns to spring on D41', () => {
    const light = (day: number, minute: number) => daylight(calendarAt(tickAt(day, minute)));
    expect([299, 300, 419, 420, 989, 990, 1109, 1110].map((minute) => light(40, minute))).toEqual([
      'night',
      'dawn',
      'dawn',
      'day',
      'day',
      'dusk',
      'dusk',
      'night',
    ]);
    expect(boundaryAt(tickAt(41, 360))?.season).toBe('newleaf');
    expect([990, 1080, 1199, 1200].map((minute) => light(41, minute))).toEqual([
      'day',
      'dusk',
      'dusk',
      'night',
    ]);
  });

  it('rolls wind and seasonal weather at dawn using only world RNG', () => {
    const state = freePlay(tickAt(31, 360) - 1);
    state.rng.world = 43;
    const { state: winter } = createSession(state, { clock }, 1).step();
    expect(winter.windDirection).toBe(0);
    expect(winter.rng).toEqual({ ...state.rng, world: nextWord(nextWord(43)) });
    expect(winter.season).toBe('leafbare');
    expect(winter.weather).toBe('snow');
  });

  it('guards the afternoon check for clear days and setpieces, then rolls only when eligible', () => {
    const afternoon = (day: number, seed: number, setpiece = false) => {
      const state = freePlay(tickAt(day, 840));
      state.rng.world = seed;
      const boundary = boundaryAt(state.tick);
      if (!boundary) throw new Error('Missing afternoon');
      const inSetpiece = createBoundary(calendarTasks(balance, () => setpiece));
      return { ...state, ...inSetpiece(state, boundary)?.patch };
    };
    expect(afternoon(3, 1).rng.world).toBe(1);
    expect(afternoon(4, 1, true).rng.world).toBe(1);
    expect(afternoon(4, 1).rng.world).toBe(nextWord(nextWord(1)));
    expect(afternoon(4, 8192).rng.world).toBe(nextWord(8192));
  });
});
