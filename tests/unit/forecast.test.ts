import { describe, expect, it } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import { tickAt } from '../../src/game/core/clock.ts';
import type { GameState } from '../../src/game/core/state.ts';
import { forecastMeal } from '../../src/game/systems/forecast.ts';
import { hunterOrder } from '../../src/game/systems/hunters.ts';
import { openDay } from '../../src/game/systems/supply.ts';
import { caught, freeGame, sliceGame, stock } from '../fixtures/game.ts';

function at(minute: number, portions: number, change: (state: GameState) => void = () => {}) {
  const state = freeGame(6, minute);
  stock(state, portions);
  Object.assign(state.schedule, openDay(state, 6, balance, content));
  change(state);
  const before = structuredClone(state);
  const forecast = forecastMeal(state, state.tick, balance, content);
  // Neither the state nor any random number is touched.
  expect(state).toEqual(before);
  return forecast;
}
const leave = (shift: string) => (state: GameState) => {
  for (const duty of state.schedule.departures) if (duty.shift === shift) duty.departed = true;
};

describe('forecast of the next common meal', () => {
  it('counts who will be hungry and who is still on the way', () => {
    // 10 + 7 at noon for the five in need.
    expect(at(8 * 60, 10)).toEqual({
      day: 6,
      meal: 'noon',
      stock: 17,
      coming: 7,
      hungry: 5,
      left: 12,
      emergency: false,
    });
    expect(at(10 * 60, 10, leave('morning'))).toMatchObject({ coming: 0, stock: 10, left: 5 });
    expect(at(13 * 60, 10)).toMatchObject({ meal: 'evening', coming: 6, hungry: 16, left: 0 });
    expect(at(17 * 60, 10)).toMatchObject({ meal: 'evening', coming: 0, stock: 10, left: 0 });
    // After the evening meal it looks at the noon of the next day.
    expect(at(19 * 60, 10)).toMatchObject({ day: 7, meal: 'noon', coming: 7, hungry: 5, left: 12 });
  });

  it('leaves out who has eaten today, but not tomorrow', () => {
    const served = (state: GameState) => {
      state.schedule.needs['kit1'] = { meal: { tick: state.tick, itemId: 'prey/1' } };
    };
    expect(at(8 * 60, 10, served).hungry).toBe(4);
    expect(at(13 * 60, 10, served).hungry).toBe(15);
    expect(at(19 * 60, 10, served).hungry).toBe(5);
  });

  it('knows what spoils before the meal and what does not fit into the pile', () => {
    const aging = (state: GameState) => {
      const old = { caughtAtTick: tickAt(5, 600), spoilAtTick: tickAt(7, 360) };
      state.freshKill.push(caught(state, 'rabbit', old));
    };
    expect(at(19 * 60, 4, aging)).toMatchObject({ day: 7, stock: 4 + 7 });
    expect(at(13 * 60, 4, aging)).toMatchObject({ day: 6, stock: 4 + 3 + 6 });
    expect(at(8 * 60, 38)).toMatchObject({ coming: 7, stock: 40, left: 35 });
  });

  it('uses the hunters as they are, a reserve for a companion and the weather of today', () => {
    const hurt = (state: GameState) => {
      const birch = state.npcs['birch'];
      if (birch) birch.injury = 'wounded';
    };
    expect(at(8 * 60 - 1, 0, hurt).coming).toBe(3);
    const away = (state: GameState) => {
      const birch = state.npcs['birch'];
      if (birch) birch.binding = { kind: 'companion', id: 'player' };
    };
    expect(at(8 * 60 - 1, 0, away).coming).toBe(7);
    const rain = (state: GameState) => (state.weather = 'rain');
    expect(at(7 * 60, 0, rain).coming).toBe(6);
    // Nobody knows the weather of tomorrow.
    expect(at(19 * 60, 0, rain).coming).toBe(7);
    // A share fixed at departure stays as it is.
    const lost = (state: GameState) => {
      const [first] = state.schedule.departures;
      if (first) Object.assign(first, { departed: true, share: 0 });
    };
    expect(at(8 * 60 + 30, 0, lost).coming).toBe(3);
  });

  describe('for the next noon', () => {
    const cat = (state: GameState, id: string) => {
      const found = state.npcs[id];
      if (!found) throw new Error(`no cat ${id}`);
      return found;
    };
    /** The evening of day six, with everybody fed. Amber and Birch hunt on the next morning. */
    const evening = (change: (state: GameState) => void) =>
      at(19 * 60, 10, (state) => {
        for (const { id } of content.npcs) {
          state.schedule.needs[id] = { meal: { tick: state.tick, itemId: 'prey/1' } };
        }
        change(state);
      });
    const [first, second] = hunterOrder(7, content);
    if (!first || !second) throw new Error('no hunters');

    it('expects whoever rests to be well again, but nobody else', () => {
      const hurt = (activity: 'recovering' | 'idle') => (state: GameState) => {
        Object.assign(cat(state, first), { injury: 'bruised', activity });
      };
      expect(evening(hurt('recovering'))).toMatchObject({ coming: 7, hungry: 5, left: 12 });
      expect(evening(hurt('idle'))).toMatchObject({ coming: 3, hungry: 6, left: 7 });
    });

    it('counts the meal of today, which makes a weak hunter strong enough', () => {
      const weak = (state: GameState) => {
        cat(state, first).nourishment = 0;
        cat(state, second).nourishment = 0;
      };
      expect(evening(weak).coming).toBe(7);
    });

    it('counts a missed meal, which makes a hungry hunter too weak', () => {
      const unfed = (nourishment: number) => (state: GameState) => {
        cat(state, first).nourishment = nourishment;
        state.schedule.needs[first] = {};
      };
      expect(evening(unfed(1)).coming).toBe(3);
      expect(evening(unfed(2)).coming).toBe(7);
    });

    it('plans with the hunters of tomorrow, not with those of today', () => {
      // Birch hunts today and stands by tomorrow. Its share of today is long gone.
      const today = hunterOrder(6, content)[0];
      expect(hunterOrder(7, content).slice(0, 3)).not.toContain(today);
      const hurt = (id: string) => (state: GameState) => void (cat(state, id).injury = 'wounded');
      expect(evening(hurt(today ?? '')).coming).toBe(7);
      expect(evening(hurt(second)).coming).toBe(4);
    });
  });

  it('names an emergency hunt until it is back', () => {
    const armed = (state: GameState) => (state.schedule.emergencyDay = 6);
    expect(at(8 * 60, 0, armed)).toMatchObject({ coming: 13, emergency: true });
    expect(at(9 * 60 + 30, 0, armed)).toMatchObject({ coming: 0, emergency: false });
    expect(at(19 * 60, 0, armed)).toMatchObject({ emergency: false });
  });

  it('expects the bigger shares of the training days', () => {
    const state = sliceGame();
    expect(forecastMeal(state, state.tick, balance, content)).toMatchObject({
      coming: 9,
      stock: 29,
      left: 24,
    });
  });
});
