import { describe, expect, it } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import { calendarAt, tickAt } from '../../src/game/core/clock.ts';
import {
  finishCampSleep,
  integrateNeeds,
  type NeedContext,
  type NeedWarning,
} from '../../src/game/systems/needs.ts';
import { calendarIntervals, TICKS_PER_HOUR as hour } from '../../src/game/world/calendar.ts';

const awake: NeedContext = {
  activity: 'awake',
  weather: 'clear',
  difficulty: 'normal',
  safeCamp: false,
  tutorial: false,
};
const camp = { ...awake, safeCamp: true };
const sleep: NeedContext = { ...camp, activity: 'sleep' };
const full = { hp: 100, hunger: 90, energy: 100 };

describe('SIM-02 calendar needs', () => {
  it('charges nine hours from D9 21:00 through D10 dawn exactly once', () => {
    const from = tickAt(9, 21 * 60);
    const to = tickAt(10, 360);
    const intervals = [...calendarIntervals(from, to)];
    expect(calendarAt(to).day).toBe(10);
    for (const context of [awake, sleep]) {
      let state = full;
      for (const { start, end } of intervals) {
        state = integrateNeeds(state, end - start, context, balance).vitals;
      }
      expect(state).toEqual(integrateNeeds(full, to - from, context, balance).vitals);
      expect(state).toMatchObject(
        context === awake ? { hunger: 54, energy: 55 } : { hunger: 76.5, energy: 100 },
      );
    }
  });

  it.each([
    ['easy', 3.375, 1.125],
    ['normal', 4.5, 1.5],
    ['hard', 5.175, 1.725],
  ] as const)(
    'scales hunger in %s, with the snow surcharge only when awake',
    (difficulty, day, night) => {
      for (const context of [awake, sleep]) {
        const { vitals } = integrateNeeds(
          full,
          hour,
          { ...context, difficulty, weather: 'snow' },
          balance,
        );
        expect(vitals.hunger).toBe(full.hunger - (context === awake ? day : night));
      }
    },
  );

  it('carries exact fractional rates and warning offsets through individual ticks and a reload', () => {
    const context: NeedContext = { ...camp, weather: 'snow', difficulty: 'hard' };
    const start = { hp: 91, hunger: 58, energy: 36, safeTicks: 7, starvingTicks: 0 };
    const duration = 14 * hour;
    const batch = integrateNeeds(start, duration, context, balance);
    const warnings: NeedWarning[] = [];
    let state = start;
    for (let tick = 0; tick < duration; tick += 1) {
      if (tick === 527) state = JSON.parse(JSON.stringify(state)) as typeof start;
      const step = integrateNeeds(state, 1, context, balance);
      state = step.vitals;
      for (const warning of step.warnings) warnings.push({ ...warning, afterTicks: tick + 1 });
    }
    expect({ vitals: state, warnings, elapsedTicks: duration }).toEqual(batch);
    expect(state.hp).toBe(89);
  });

  it('warns once on each downward crossing and rearms after food or rest', () => {
    const start = { hp: 100, hunger: 34, energy: 25 };
    const { vitals, warnings } = integrateNeeds(start, 6 * hour, awake, balance);
    expect(warnings).toEqual([
      { stat: 'hunger', threshold: 30, afterTicks: hour },
      { stat: 'energy', threshold: 20, afterTicks: hour },
      { stat: 'energy', threshold: 0, afterTicks: 5 * hour },
      { stat: 'hunger', threshold: 10, afterTicks: 6 * hour },
    ]);
    expect(integrateNeeds(vitals, 1, awake, balance).warnings).toEqual([]);
    const fed = { ...vitals, hunger: 34 };
    const rested = integrateNeeds(fed, 2 * hour, sleep, balance);
    expect(rested.warnings).toEqual([]);
    expect(integrateNeeds(rested.vitals, 2 * hour, awake, balance).warnings).toEqual([
      { stat: 'hunger', threshold: 30, afterTicks: Math.ceil(hour / 4) },
      { stat: 'energy', threshold: 20, afterTicks: 900 },
    ]);
  });

  it('restores exactly 25 energy over a nap, with no full-night bonus', () => {
    const before = { hp: 40, hunger: 45, energy: 10 };
    const result = integrateNeeds(before, 2 * hour, { ...camp, activity: 'nap' }, balance);
    expect(result.vitals).toMatchObject({ hp: 40, hunger: 42, energy: 35 });
    expect(finishCampSleep({ hp: 40, injury: 'bruised' }, balance)).toEqual({
      hp: 60,
      injury: 'none',
    });
    expect(finishCampSleep({ hp: 90, injury: 'wounded' }, balance)).toEqual({
      hp: 100,
      injury: 'wounded',
    });
  });

  it('counts only uninterrupted safe camp hours, including exact threshold endpoints', () => {
    const start = { hp: 75, hunger: 54, energy: 35 };
    const almost = integrateNeeds(start, hour - 1, camp, balance).vitals;
    expect(almost).toMatchObject({ hp: 75, safeTicks: hour - 1 });
    expect(integrateNeeds(almost, 1, camp, balance).vitals).toMatchObject({
      hp: 77,
      hunger: 50,
      energy: 30,
      safeTicks: 0,
    });
    expect(integrateNeeds(almost, 1, awake, balance).vitals).toMatchObject({
      hp: 75,
      safeTicks: 0,
    });
    expect(integrateNeeds({ ...almost, hunger: 50 }, 1, camp, balance).vitals).toMatchObject({
      hp: 75,
      safeTicks: 0,
    });
    expect(integrateNeeds({ ...almost, energy: 30 }, 1, camp, balance).vitals).toMatchObject({
      hp: 75,
      safeTicks: 0,
    });
  });

  it('starts the healing hour only when sleep has restored enough energy', () => {
    const start = { hp: 80, hunger: 53, energy: 17 };
    const almost = integrateNeeds(start, 2 * hour - 1, sleep, balance);
    expect(almost.vitals).toMatchObject({ hp: 80, safeTicks: hour - 1 });
    expect(integrateNeeds(start, 3 * hour, sleep, balance).vitals).toMatchObject({
      hp: 82,
      safeTicks: 0,
    });
  });

  it('charges no damage on reaching zero and resets the starvation hour on eating', () => {
    const start = { ...full, hunger: 4 };
    const almost = integrateNeeds(start, 2 * hour - 1, awake, balance).vitals;
    expect(almost).toMatchObject({ hp: 100, hunger: 0, starvingTicks: hour - 1 });
    expect(integrateNeeds(almost, 1, awake, balance).vitals).toMatchObject({
      hp: 98,
      starvingTicks: 0,
    });
    const fed = { ...almost, hunger: 40 };
    expect(integrateNeeds(fed, 1, awake, balance).vitals).toMatchObject({
      hp: 100,
      starvingTicks: 0,
    });
  });

  it('stops at the lethal hour during sleep and never revives or integrates a dead player', () => {
    const start = { hp: 3, hunger: 0, energy: 0, starvingTicks: hour - 1 };
    const death = integrateNeeds(start, 8 * hour, sleep, balance);
    expect(death.elapsedTicks).toBe(hour + 1);
    expect(death.vitals.hp).toBe(0);
    expect(death.vitals.energy).toBeCloseTo(13 + 13 / hour, 10);
    expect(integrateNeeds(death.vitals, hour, awake, balance).elapsedTicks).toBe(0);
    expect(finishCampSleep({ hp: 0, injury: 'bruised' }, balance)).toEqual({
      hp: 0,
      injury: 'bruised',
    });
  });

  it('keeps the training and night vigil floors and freezes all counters while held', () => {
    const tutorial = { ...awake, tutorial: true };
    const start = { hp: 1, hunger: 41, energy: 31 };
    const day = integrateNeeds(start, 14 * hour, tutorial, balance);
    expect(day.vitals).toMatchObject({ hp: 1, hunger: 20, energy: 0 });
    const vigil = integrateNeeds(start, 10 * hour, { ...tutorial, activity: 'vigil' }, balance);
    expect(vigil.vitals).toMatchObject({ hp: 1, hunger: 40, energy: 30 });
    expect(vigil.warnings).toEqual([]);
    const held = { ...full, safeTicks: hour - 1, starvingTicks: 0 };
    expect(integrateNeeds(held, 0, tutorial, balance)).toEqual({
      vitals: held,
      elapsedTicks: 0,
      warnings: [],
    });
    expect(() => integrateNeeds(full, -1, awake, balance)).toThrow(RangeError);
    expect(() => integrateNeeds(full, 0.1, awake, balance)).toThrow(RangeError);
  });
});
