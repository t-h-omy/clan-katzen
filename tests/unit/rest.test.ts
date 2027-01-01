import { describe, expect, it } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import { calendarAt, tickAt } from '../../src/game/core/clock.ts';
import type { DomainFact, ModalCommand, RestMode } from '../../src/game/core/commands.ts';
import type { Session } from '../../src/game/core/session.ts';
import { calendarTasks, createBoundary } from '../../src/game/systems/calendar.ts';
import { createResting, sleepingPlace } from '../../src/game/systems/rest.ts';
import type { Rules } from '../../src/game/systems/session.ts';
import { createSession } from '../../src/game/systems/session.ts';
import { standsAt } from '../../src/game/world/validate-maps.ts';
import { createWorld } from '../../src/game/world/world.ts';
import { sliceGame } from '../fixtures/game.ts';

const world = createWorld(content);
const resting = createResting(balance, content.pois);

/** Free play at a legal point next to the den of the current rank. */
function atDen(day: number, minute: number, rank: 'apprentice' | 'warrior' = 'apprentice') {
  const state = sliceGame();
  state.tutorial.stage = 'done';
  state.player.rank = rank;
  const den = content.pois.find(({ id }) => id === sleepingPlace(state));
  if (!den) throw new Error('den missing');
  const [spot] = standsAt(world, den, balance.movement.interactionRange);
  if (!spot) throw new Error('no place to stand at the den');
  state.player.pos = { zone: 'camp', ...spot };
  state.tick = tickAt(day, minute);
  Object.assign(state, calendarAt(state.tick));
  state.schedule.lastBoundary = state.tick - (state.tick % 750);
  return state;
}

function rester(session: Session) {
  let seq = 0;
  session.setLease({ type: 'acquire', owner: 'place', reason: 'dialog' });
  return (command: ModalCommand, lease = 'place', expectedRevision = session.revision) =>
    session.transact({
      generation: session.generation,
      lease,
      expectedRevision,
      seq: (seq += 1),
      command,
    });
}

const baseRules = (extra: Partial<Rules> = {}): Rules => ({
  boundary: createBoundary(calendarTasks(balance)),
  rest: resting.rule,
  ...extra,
});

describe('rest at the den', () => {
  it('offers rest only at the den of the current rank', () => {
    const state = atDen(9, 21 * 60);
    expect(resting.options(state)).toMatchObject({
      place: 'apprenticeDen',
      atPlace: true,
      plans: { night: { ok: true }, nap: { ok: false, reason: 'tooEarly' } },
    });
    state.player.rank = 'warrior';
    expect(resting.options(state)).toMatchObject({ place: 'warriorDen', atPlace: false });
    const session = createSession(state, baseRules(), 1);
    expect(rester(session)({ type: 'Sleep', mode: 'night' })).toEqual({
      status: 'rejected',
      reason: 'illegal',
    });
    expect(session.snapshot()).toEqual(state);
    expect(resting.options(atDen(9, 21 * 60, 'warrior'))).toMatchObject({ atPlace: true });
  });

  it('needs the top lease, the current revision and both calendar rules', () => {
    const state = atDen(9, 21 * 60);
    const night: ModalCommand = { type: 'Sleep', mode: 'night' };
    const session = createSession(state, baseRules(), 1);
    const send = rester(session);
    expect(send(night, 'map')).toMatchObject({ reason: 'notTopLease' });
    expect(send(night, 'place', 9)).toMatchObject({ reason: 'staleRevision' });
    const withoutBoundary = createSession(state, { rest: resting.rule }, 1);
    expect(rester(withoutBoundary)(night)).toMatchObject({ reason: 'illegal' });
    expect(session.snapshot()).toEqual(state);
  });

  it('refuses a kind of rest that does not exist and leaves a held clock alone', () => {
    const state = atDen(1, 20 * 60);
    state.tutorial = { stage: 'T03', clockHeld: true, misses: 0, preyAtStep: 0 };
    for (const tutorial of [state.tutorial, { ...state.tutorial, stage: 'done' as const }]) {
      const session = createSession({ ...state, tutorial }, baseRules(), 1);
      const before = session.snapshot();
      const outcome = rester(session)({ type: 'Sleep', mode: 'forever' as RestMode });
      expect(outcome).toEqual({ status: 'rejected', reason: 'illegal' });
      expect(session.snapshot()).toEqual(before);
      expect(session.revision).toBe(0);
    }
  });

  it('refuses a rule that touches action time or stands still, before anything changes', () => {
    const state = atDen(9, 21 * 60);
    const world = { ...state.world, activeStep: state.world.activeStep + 1 };
    for (const after of [
      { ...state, tick: state.tick + 1, world },
      { ...state, tick: state.tick + 1, world: { ...state.world, playedTime: 50 } },
      state,
    ]) {
      const session = createSession(
        state,
        baseRules({ rest: () => ({ state: after, facts: [] }) }),
        1,
      );
      expect(() => rester(session)({ type: 'Sleep', mode: 'night' })).toThrow(
        'A rest must advance the calendar only',
      );
      expect(session.snapshot()).toEqual(state);
      expect(session.revision).toBe(0);
    }
  });

  it('keeps tutorial nights locked until a lesson reports readiness', () => {
    const state = atDen(1, 20 * 60);
    state.tutorial = { stage: 'T03', clockHeld: true, misses: 0, preyAtStep: 0 };
    const locked = createSession(state, baseRules(), 1);
    expect(rester(locked)({ type: 'Sleep', mode: 'night' })).toMatchObject({ reason: 'illegal' });
    const lessons = createResting(balance, content.pois, (now) => now.tutorial.stage === 'T03');
    const ready = createSession(state, baseRules({ rest: lessons.rule }), 1);
    expect(rester(ready)({ type: 'Sleep', mode: 'night' })).toMatchObject({ status: 'applied' });
    const after = ready.snapshot();
    expect(after.tick).toBe(tickAt(2, 360));
    expect(after.tutorial.clockHeld).toBe(false);
  });

  it('applies a night at once and delivers each fact once at its own tick', () => {
    const state = atDen(9, 21 * 60);
    state.player.hunger = 31;
    state.player.energy = 25;
    const delivered: { type: string; tick: number; seenAt: number; hunger: number }[] = [];
    const quests: Rules['quests'] = (now, { type, tick }) => {
      delivered.push({ type, tick, seenAt: now.tick, hunger: now.player.hunger });
      return undefined;
    };
    const session = createSession(state, baseRules({ quests }), 1);
    const revision = session.revision;
    const outcome = rester(session)({ type: 'Sleep', mode: 'night' });
    if (outcome.status !== 'applied') throw new Error(outcome.reason);
    const after = session.snapshot();
    const dawn = tickAt(10, 360);
    expect(after).toMatchObject({ tick: dawn, day: 10, minuteOfDay: 360 });
    expect(after.schedule.lastBoundary).toBe(dawn);
    expect(after.world.activeStep).toBe(state.world.activeStep);
    expect(after.world.playedTime).toBe(state.world.playedTime);
    expect(after.player.pos).toEqual(state.player.pos);
    expect(after.player.hunger).toBeCloseTo(17.5);
    expect(after.player.energy).toBe(100);
    expect(session.revision).toBe(revision + 1);
    // Hunger crosses 30 after 40 minutes, and quests see exactly that moment.
    const crossed = state.tick + 500;
    expect(outcome.facts.map(({ type, tick }) => [type, tick])).toEqual([
      ['needWarning', crossed],
      ['dayOpened', dawn],
    ]);
    expect(delivered).toEqual([
      { type: 'needWarning', tick: crossed, seenAt: crossed, hunger: 30 },
      { type: 'dayOpened', tick: dawn, seenAt: dawn, hunger: 17.5 },
    ]);
    const last = outcome.facts.at(-1);
    expect(after.world.processedThrough).toBe(Number(last?.eventId.split('/')[1]));
    session.setLease({ type: 'release', owner: 'place' });
    expect(session.step().facts).toEqual([]);
    expect(delivered).toHaveLength(2);
  });

  it('gives facts caused at a boundary that boundary tick and delivers them once', () => {
    const state = atDen(9, 21 * 60);
    const seen: DomainFact[] = [];
    const quests: Rules['quests'] = (_, fact) => {
      seen.push(fact);
      if (fact.type !== 'dayOpened') return undefined;
      return {
        facts: [{ type: 'trackingChanged', actor: 'world', payload: { target: undefined } }],
      };
    };
    const session = createSession(state, baseRules({ quests }), 1);
    const outcome = rester(session)({ type: 'Sleep', mode: 'night' });
    if (outcome.status !== 'applied') throw new Error(outcome.reason);
    const dawn = tickAt(10, 360);
    expect(seen.map(({ type, tick }) => [type, tick])).toEqual([
      ['dayOpened', dawn],
      ['trackingChanged', dawn],
    ]);
    expect(outcome.facts).toEqual(seen);
  });

  it.each([
    ['within an hour', { hp: 2, starvingTicks: 749 }, tickAt(9, 21 * 60) + 1],
    ['exactly at dawn', { hp: 18, starvingTicks: 0 }, tickAt(10, 360)],
  ])('stops at a lethal hour %s and freezes the session like play', (_, vitals, end) => {
    const state = atDen(9, 21 * 60);
    Object.assign(state.player, { hunger: 0, ...vitals });
    const seen: DomainFact[] = [];
    const quests: Rules['quests'] = (__, fact) => void seen.push(fact);
    const session = createSession(state, baseRules({ quests }), 1);
    const outcome = rester(session)({ type: 'Sleep', mode: 'night' });
    if (outcome.status !== 'applied') throw new Error(outcome.reason);
    const after = session.snapshot();
    expect(after.player.hp).toBe(0);
    expect(after.tick).toBe(end);
    expect(outcome.facts).toEqual([]);
    expect(seen).toEqual([]);
    expect(session.view().dead).toBe(true);
    expect(session.capture(['day'])).toEqual({ ok: false, reason: 'illegal' });
    session.setLease({ type: 'release', owner: 'place' });
    expect(session.step().advanced).toBe(false);
  });

  it('forecasts the waking time and the energy without changing anything', () => {
    const state = atDen(9, 21 * 60);
    state.player.energy = 30;
    const before = structuredClone(state);
    expect(resting.options(state).plans.night).toMatchObject({
      forecast: { day: 10, minuteOfDay: 360, energy: 100, danger: undefined },
    });
    expect(state).toEqual(before);
    // A tutorial nap ends at 20:00 and brings less.
    const evening = atDen(1, 19 * 60);
    evening.tutorial.stage = 'T01';
    evening.player.energy = 10;
    expect(resting.options(evening).plans).toMatchObject({
      nap: { ok: true, forecast: { day: 1, minuteOfDay: 1200, energy: 22.5, danger: undefined } },
      night: { ok: false, reason: 'lesson' },
    });
  });

  it.each([
    [90, 100],
    [13.6, 100],
    [13.5, 100],
    [13, 100],
    [13, 1],
    [0, 100],
    [0, 19],
    [0, 18],
    [0, 1],
  ])('forecasts the danger of a night with hunger %d and health %d as it comes', (hunger, hp) => {
    const state = atDen(9, 21 * 60);
    Object.assign(state.player, { hunger, hp });
    const { night } = resting.options(state).plans;
    if (!night.ok) throw new Error(night.reason);
    const session = createSession(state, baseRules(), 1);
    expect(rester(session)({ type: 'Sleep', mode: 'night' })).toMatchObject({ status: 'applied' });
    const { player } = session.snapshot();
    const outcome = player.hp <= 0 ? 'fatal' : player.hunger <= 0 ? 'starving' : undefined;
    expect(night.forecast.danger).toBe(outcome);
    if (outcome !== 'fatal') expect(night.forecast.energy).toBe(player.energy);
  });

  it('may find a late nap harmful although the shorter rest before the gathering is not', () => {
    const state = atDen(10, 19 * 60 + 50);
    state.player.energy = 15;
    state.player.hunger = 2.8;
    expect(resting.options(state).plans).toMatchObject({
      nap: { ok: true, forecast: { minuteOfDay: 1310, danger: 'starving' } },
      gathering: { ok: true, forecast: { minuteOfDay: 1290, danger: undefined } },
    });
  });

  it('rests until the gathering without opening a day', () => {
    const state = atDen(10, 20 * 60);
    const options = resting.options(state);
    expect(options.plans.night).toMatchObject({ ok: true, meetingDay: 10 });
    expect(options.plans.gathering).toMatchObject({ ok: true });
    const session = createSession(state, baseRules(), 1);
    const outcome = rester(session)({ type: 'Sleep', mode: 'gathering' });
    if (outcome.status !== 'applied') throw new Error(outcome.reason);
    expect(session.snapshot()).toMatchObject({ day: 10, minuteOfDay: 21 * 60 + 30 });
    expect(outcome.facts.some(({ type }) => type === 'dayOpened')).toBe(false);
  });
});
