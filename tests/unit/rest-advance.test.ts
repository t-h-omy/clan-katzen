import { describe, expect, it } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import { calendarAt, tickAt } from '../../src/game/core/clock.ts';
import type { GameState } from '../../src/game/core/state.ts';
import { calendarChange } from '../../src/game/systems/calendar.ts';
import { advanceRest } from '../../src/game/systems/rest-advance.ts';
import { planRest } from '../../src/game/systems/rest-plan.ts';
import { createSession } from '../../src/game/systems/session.ts';
import { sliceGame } from '../fixtures/game.ts';

const processCalendar = (state: GameState, boundary: Parameters<typeof calendarChange>[1]) => {
  const change = calendarChange(state, boundary, balance);
  return { state: { ...state, ...change.patch }, facts: change.facts ?? [] };
};

describe('rest time advancement', () => {
  it('runs each boundary once without moving physical or real play time', () => {
    const state = sliceGame();
    state.tutorial.stage = 'done';
    state.tick = tickAt(9, 21 * 60);
    Object.assign(state, calendarAt(state.tick));
    state.player.hunger = 90;
    state.player.energy = 20;
    const plan = planRest(state, 'night');
    if (!plan.ok) throw new Error(plan.reason);
    const seen: number[] = [];
    const result = advanceRest(state, plan, balance, false, (next, boundary) => {
      if (seen.length) expect(next.schedule.lastBoundary).toBe(seen.at(-1));
      seen.push(boundary.tick);
      return processCalendar(next, boundary);
    });
    expect(seen).toHaveLength(9);
    expect(new Set(seen).size).toBe(9);
    expect(result.state.tick).toBe(tickAt(10, 360));
    expect(result.state.world.activeStep).toBe(state.world.activeStep);
    expect(result.state.world.playedTime).toBe(state.world.playedTime);
    expect(result.state.player.hunger).toBeCloseTo(76.5);
    expect(result.state.player.energy).toBe(100);
    expect(result.completed).toBe(true);
    expect(result.facts).toContainEqual({
      type: 'dayOpened',
      actor: 'world',
      payload: { day: 10 },
    });
    expect(state.tick).toBe(tickAt(9, 21 * 60));
  });

  it('prorates a tutorial nap cut short at 20:00', () => {
    const state = sliceGame();
    state.tick = tickAt(1, 19 * 60);
    Object.assign(state, calendarAt(state.tick));
    state.player.energy = 10;
    const plan = planRest(state, 'nap');
    if (!plan.ok) throw new Error(plan.reason);
    const result = advanceRest(state, plan, balance, false, processCalendar);
    expect(result.state.player.energy).toBeCloseTo(22.5);
    expect(result.state.tutorial.clockHeld).toBe(true);
    expect(result.state.tick).toBe(tickAt(1, 20 * 60));
  });

  it('releases the tutorial clock after an approved night', () => {
    const state = sliceGame();
    state.tick = tickAt(1, 20 * 60);
    Object.assign(state, calendarAt(state.tick));
    state.tutorial = { ...state.tutorial, stage: 'T03', clockHeld: true };
    const plan = planRest(state, 'night', true);
    if (!plan.ok) throw new Error(plan.reason);
    expect(() => advanceRest(state, plan, balance, false, processCalendar)).toThrow(
      'Stale rest plan',
    );
    const result = advanceRest(state, plan, balance, true, processCalendar);
    expect(result.state.tick).toBe(tickAt(2, 360));
    expect(result.state.tutorial.clockHeld).toBe(false);
    const session = createSession(result.state, {}, 1);
    expect(session.step().state.tick).toBe(tickAt(2, 360) + 1);
  });

  it('interrupts rest at fatal starvation without processing later boundaries', () => {
    const state = sliceGame();
    state.tutorial.stage = 'done';
    state.player.energy = 10;
    state.player.hunger = 0;
    state.player.hp = 2;
    state.player.starvingTicks = 749;
    const plan = planRest(state, 'nap');
    if (!plan.ok) throw new Error(plan.reason);
    let boundaries = 0;
    const result = advanceRest(state, plan, balance, false, (next) => {
      boundaries += 1;
      return { state: next, facts: [] };
    });
    expect(result.completed).toBe(false);
    expect(result.state.player.hp).toBe(0);
    expect(result.state.tick).toBe(1);
    expect(boundaries).toBe(0);
  });

  it('rejects plans invalidated by a move or a change in energy', () => {
    const state = sliceGame();
    state.tutorial.stage = 'done';
    state.player.energy = 20;
    const plan = planRest(state, 'nap');
    if (!plan.ok) throw new Error(plan.reason);
    const moved = structuredClone(state);
    moved.player.pos.zone = 'sand';
    expect(() => advanceRest(moved, plan, balance, false, processCalendar)).toThrow(
      'Stale rest plan',
    );
    state.player.energy = 21;
    expect(() => advanceRest(state, plan, balance, false, processCalendar)).toThrow(
      'Stale rest plan',
    );
  });

  it('rejects a boundary handler that changes player vitals', () => {
    const state = sliceGame();
    state.tutorial.stage = 'done';
    state.player.energy = 20;
    const plan = planRest(state, 'nap');
    if (!plan.ok) throw new Error(plan.reason);
    expect(() =>
      advanceRest(state, plan, balance, false, (next) => {
        next.player.hp -= 1;
        return { state: next, facts: [] };
      }),
    ).toThrow('Boundary changed player vitals');
  });

  it('does not apply the overnight health bonus to a nap', () => {
    const state = sliceGame();
    state.tutorial.stage = 'done';
    state.player.energy = 20;
    state.player.hp = 60;
    const plan = planRest(state, 'nap');
    if (!plan.ok) throw new Error(plan.reason);
    // Two hours of safe-camp healing apply, but the separate night bonus does not.
    expect(advanceRest(state, plan, balance, false, processCalendar).state.player.hp).toBe(62);
  });
});
