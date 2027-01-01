import { describe, expect, it } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import { calendarAt, tickAt } from '../../src/game/core/clock.ts';
import type { DomainFact } from '../../src/game/core/commands.ts';
import type { GameState } from '../../src/game/core/state.ts';
import { calendarTasks, createBoundary } from '../../src/game/systems/calendar.ts';
import { integrateNeeds } from '../../src/game/systems/needs.ts';
import { advanceRest } from '../../src/game/systems/rest-advance.ts';
import { planRest } from '../../src/game/systems/rest-plan.ts';
import type { RestHandlers } from '../../src/game/systems/session.ts';
import { createSession } from '../../src/game/systems/session.ts';
import { sliceGame } from '../fixtures/game.ts';

const boundary = createBoundary(calendarTasks(balance));
/** Stamps facts like the session, but without quests. */
const deliver: RestHandlers['deliver'] = (state, drafts) => ({
  state,
  facts: drafts.map((draft): DomainFact => ({
    ...draft,
    eventId: 'fact/1',
    tick: state.tick,
    step: state.world.activeStep,
  })),
});
const live: RestHandlers = { boundary, deliver };

/** Every delivery with facts, as a quest would see it. */
function recorder(effect: (state: GameState, types: string[]) => GameState = (state) => state) {
  const seen: { types: string[]; tick: number; player: GameState['player'] }[] = [];
  const recording: RestHandlers['deliver'] = (state, drafts) => {
    const types = drafts.map(({ type }) => type);
    if (types.length > 0) seen.push({ types, tick: state.tick, player: state.player });
    const { facts } = deliver(state, drafts);
    return { state: types.length > 0 ? effect(state, types) : state, facts };
  };
  return { seen, handlers: { boundary, deliver: recording } satisfies RestHandlers };
}

function freeAt(day: number, minute: number, player: Partial<GameState['player']> = {}) {
  const state = sliceGame();
  state.tutorial.stage = 'done';
  state.tick = tickAt(day, minute);
  Object.assign(state, calendarAt(state.tick));
  Object.assign(state.player, player);
  return state;
}
function approve(state: GameState, mode: 'night' | 'nap' | 'evening', lessonReady = false) {
  const plan = planRest(state, mode, lessonReady);
  if (!plan.ok) throw new Error(plan.reason);
  return plan;
}

describe('rest time advancement', () => {
  it('runs each boundary once without moving physical or real play time', () => {
    const state = freeAt(9, 21 * 60, { hunger: 90, energy: 20 });
    const seen: number[] = [];
    const result = advanceRest(state, approve(state, 'night'), balance, false, {
      boundary(next, at) {
        if (seen.length) expect(next.schedule.lastBoundary).toBe(seen.at(-1));
        expect(next.tick).toBe(at.tick);
        seen.push(at.tick);
        return boundary(next, at);
      },
      deliver,
    });
    expect(seen).toHaveLength(9);
    expect(new Set(seen).size).toBe(9);
    expect(result.state.tick).toBe(tickAt(10, 360));
    expect(result.state.world.activeStep).toBe(state.world.activeStep);
    expect(result.state.world.playedTime).toBe(state.world.playedTime);
    expect(result.state.player.hunger).toBeCloseTo(76.5);
    expect(result.state.player.energy).toBe(100);
    expect(result.completed).toBe(true);
    expect(result.facts).toMatchObject([
      { type: 'dayOpened', tick: tickAt(10, 360), payload: { day: 10 } },
    ]);
    expect(state.tick).toBe(tickAt(9, 21 * 60));
  });

  it('hands out facts at their own tick, after the needs of that tick', () => {
    const state = freeAt(9, 21 * 60, { hunger: 31, energy: 20, hp: 50 });
    const { seen, handlers } = recorder();
    const result = advanceRest(state, approve(state, 'night'), balance, false, handlers);
    // One point of hunger lasts 40 minutes asleep. The warning interrupts the first hour.
    expect(seen.map(({ types, tick }) => ({ types, tick }))).toEqual([
      { types: ['needWarning'], tick: state.tick + 500 },
      { types: ['dayOpened'], tick: tickAt(10, 360) },
    ]);
    expect(seen[0]?.player.hunger).toBe(30);
    // Dawn finds the rested cat, with the effects of the whole night.
    expect(seen[1]?.player).toMatchObject({ hunger: 17.5, energy: 100, hp: 70 });
    expect(result.state.player).toMatchObject({ hunger: 17.5, energy: 100, hp: 70 });
  });

  it('puts calendar facts before a warning of the same tick, as in play', () => {
    // Falls to 30 exactly at dawn: nine hours cost 13.5.
    const state = freeAt(9, 21 * 60, { hunger: 43.5 });
    const { seen, handlers } = recorder();
    advanceRest(state, approve(state, 'night'), balance, false, handlers);
    expect(seen).toMatchObject([{ types: ['dayOpened', 'needWarning'], tick: tickAt(10, 360) }]);
  });

  it('continues with what a delivered fact changed', () => {
    const state = freeAt(9, 21 * 60, { hunger: 31 });
    let meals = 0;
    const { seen, handlers } = recorder((now, types) => {
      if (!types.includes('needWarning') || (meals += 1) > 1) return now;
      return { ...now, player: { ...now.player, hunger: 33 } };
    });
    const result = advanceRest(state, approve(state, 'night'), balance, false, handlers);
    expect(seen.map(({ types, tick }) => [types.join(), tick - state.tick])).toEqual([
      ['needWarning', 500],
      ['needWarning', 2000],
      ['dayOpened', 6750],
    ]);
    // 6250 ticks after the meal at 1.5 an hour.
    expect(result.state.player.hunger).toBeCloseTo(33 - 12.5, 9);
  });

  it('ends at once when a delivered fact kills the cat', () => {
    const state = freeAt(9, 21 * 60, { hunger: 31 });
    const { seen, handlers } = recorder((now) => ({ ...now, player: { ...now.player, hp: 0 } }));
    const result = advanceRest(state, approve(state, 'night'), balance, false, handlers);
    expect(result).toMatchObject({ completed: false, state: { tick: state.tick + 500 } });
    expect(seen).toHaveLength(1);
  });

  it('prorates a tutorial nap cut short at 20:00', () => {
    const state = sliceGame();
    state.tick = tickAt(1, 19 * 60);
    Object.assign(state, calendarAt(state.tick));
    state.player.energy = 10;
    const result = advanceRest(state, approve(state, 'nap'), balance, false, live);
    expect(result.state.player.energy).toBeCloseTo(22.5);
    expect(result.state.tutorial.clockHeld).toBe(true);
    expect(result.state.tick).toBe(tickAt(1, 20 * 60));
  });

  it('lets a cat that waits for the evening get hungry and tired like any other', () => {
    const state = sliceGame();
    state.tick = tickAt(1, 14 * 60);
    Object.assign(state, calendarAt(state.tick));
    state.tutorial.stage = 'T03';
    const plan = approve(state, 'evening', true);
    const { state: after, facts } = advanceRest(state, plan, balance, true, live);
    expect(after.tick).toBe(tickAt(1, 20 * 60));
    const { weather, settings, player } = state;
    const context = { weather, difficulty: settings.difficulty, safeCamp: true, tutorial: true };
    const ticks = plan.end - plan.start;
    const awake = integrateNeeds(player, ticks, { ...context, activity: 'awake' }, balance).vitals;
    expect(after.player.energy).toBeCloseTo(awake.energy, 6);
    expect(after.player.hunger).toBeCloseTo(awake.hunger, 6);
    expect(after.player.energy).toBeLessThan(player.energy);
    expect(facts.map(({ type }) => type)).not.toContain('dayOpened');
  });

  it('ends a jump and a drink, which nobody does asleep', () => {
    const state = freeAt(9, 21 * 60);
    state.player.action = { kind: 'drink', startStep: state.world.activeStep };
    const result = advanceRest(state, approve(state, 'night'), balance, false, live);
    expect(result.state.player).not.toHaveProperty('action');
    expect(state.player).toHaveProperty('action');
  });

  it('releases the tutorial clock after an approved night', () => {
    const state = sliceGame();
    state.tick = tickAt(1, 20 * 60);
    Object.assign(state, calendarAt(state.tick));
    state.tutorial = { ...state.tutorial, stage: 'T03', clockHeld: true };
    const plan = approve(state, 'night', true);
    expect(() => advanceRest(state, plan, balance, false, live)).toThrow('Stale rest plan');
    const result = advanceRest(state, plan, balance, true, live);
    expect(result.state.tick).toBe(tickAt(2, 360));
    expect(result.state.tutorial.clockHeld).toBe(false);
    const session = createSession(result.state, {}, 1);
    expect(session.step().state.tick).toBe(tickAt(2, 360) + 1);
  });

  it.each([
    ['within an hour', 749, 1],
    ['exactly at a boundary', 0, 750],
  ])('stops at fatal starvation %s and tells nobody', (_, starvingTicks, after) => {
    const state = freeAt(9, 21 * 60, { hunger: 0, hp: 2, starvingTicks });
    let boundaries = 0;
    const { seen, handlers } = recorder();
    const result = advanceRest(state, approve(state, 'night'), balance, false, {
      ...handlers,
      boundary() {
        boundaries += 1;
        return { facts: [{ type: 'dayOpened', actor: 'world', payload: { day: 10 } }] };
      },
    });
    expect(result.completed).toBe(false);
    expect(result.state.player.hp).toBe(0);
    expect(result.state.tick).toBe(state.tick + after);
    expect(boundaries).toBe(0);
    expect(seen).toEqual([]);
    expect(result.facts).toEqual([]);
  });

  it('does not open the day for a cat that starves exactly at dawn', () => {
    const state = freeAt(9, 21 * 60, { hunger: 0, hp: 18 });
    const { seen, handlers } = recorder();
    const result = advanceRest(state, approve(state, 'night'), balance, false, handlers);
    expect(result).toMatchObject({ completed: false, state: { tick: tickAt(10, 360) }, facts: [] });
    expect(result.state.player.hp).toBe(0);
    expect(seen).toEqual([]);
  });

  it('rejects plans invalidated by a move or a change in energy', () => {
    const state = freeAt(1, 360, { energy: 20 });
    const plan = approve(state, 'nap');
    const moved = structuredClone(state);
    moved.player.pos.zone = 'sand';
    expect(() => advanceRest(moved, plan, balance, false, live)).toThrow('Stale rest plan');
    state.player.energy = 21;
    expect(() => advanceRest(state, plan, balance, false, live)).toThrow('Stale rest plan');
  });

  it('rejects a boundary handler that changes vitals or time', () => {
    const state = freeAt(1, 360, { energy: 20 });
    const plan = approve(state, 'nap');
    const run = (change: (state: Readonly<GameState>) => Partial<GameState>) =>
      advanceRest(state, plan, balance, false, {
        ...live,
        boundary: (next) => ({ patch: change(next) }),
      });
    expect(() => run(({ player }) => ({ player: { ...player, hp: player.hp - 1 } }))).toThrow(
      'Boundary changed player vitals',
    );
    expect(() => run(({ tick }) => ({ tick: tick + 1 }))).toThrow('Boundary changed rest time');
    // Other fields of the player are fine and stay.
    const renamed = run(({ player }) => ({ player: { ...player, currentName: 'Mondfell' } }));
    expect(renamed.state.player).toMatchObject({ currentName: 'Mondfell', energy: 45 });
  });

  it('does not apply the overnight health bonus to a nap', () => {
    const state = freeAt(1, 360, { energy: 20, hp: 60 });
    // Two hours of safe-camp healing apply, but the separate night bonus does not.
    const result = advanceRest(state, approve(state, 'nap'), balance, false, live);
    expect(result.state.player.hp).toBe(62);
  });
});
