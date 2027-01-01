import { describe, expect, it } from 'vitest';
import { calendarAt, tickAt } from '../../src/game/core/clock.ts';
import type { RestMode } from '../../src/game/core/commands.ts';
import { planRest } from '../../src/game/systems/rest-plan.ts';
import { sliceGame } from '../fixtures/game.ts';

function freeAt(day: number, minute: number) {
  const state = sliceGame();
  state.tutorial.stage = 'done';
  state.tick = tickAt(day, minute);
  Object.assign(state, calendarAt(state.tick));
  return state;
}

describe('rest planning', () => {
  it('rejects unsafe and early rest and permits both choices at low energy', () => {
    const state = freeAt(4, 12 * 60);
    expect(planRest(state, 'night')).toEqual({ ok: false, reason: 'tooEarly' });
    state.player.energy = 20;
    expect(planRest(state, 'nap')).toMatchObject({ ok: true, end: tickAt(4, 14 * 60) });
    expect(planRest(state, 'night')).toMatchObject({ ok: true, end: tickAt(5, 6 * 60) });
    state.player.pos.zone = 'sand';
    expect(planRest(state, 'night')).toEqual({ ok: false, reason: 'unsafe' });
  });

  it('warns only when the regular gathering starts during the planned sleep', () => {
    const before = freeAt(10, 20 * 60);
    expect(planRest(before, 'night')).toMatchObject({ ok: true, meetingDay: 10 });
    expect(planRest(before, 'gathering')).toMatchObject({
      ok: true,
      start: before.tick,
      end: tickAt(10, 21 * 60 + 30),
    });
    const after = freeAt(10, 23 * 60);
    expect(planRest(after, 'night')).toMatchObject({ ok: true, meetingDay: 10 });
    const finished = freeAt(10, 2 * 60);
    expect(planRest(finished, 'night')).toMatchObject({
      ok: true,
      start: finished.tick,
      end: tickAt(11, 6 * 60),
    });
    expect(planRest(after, 'nap')).toEqual({ ok: false, reason: 'tooEarly' });
  });

  it('keeps the first lessons and vigil from being skipped', () => {
    const training = sliceGame();
    training.tick = tickAt(1, 20 * 60);
    Object.assign(training, calendarAt(training.tick));
    expect(planRest(training, 'night')).toEqual({ ok: false, reason: 'lesson' });
    training.tutorial.stage = 'T08';
    expect(planRest(training, 'night')).toEqual({ ok: false, reason: 'lesson' });
    training.tutorial.stage = 'T03';
    expect(planRest(training, 'night')).toEqual({ ok: false, reason: 'lesson' });
    expect(planRest(training, 'night', true)).toMatchObject({ ok: true, end: tickAt(2, 360) });
  });

  it('names the lesson, not the hour, as the reason for a locked night', () => {
    const training = sliceGame();
    training.tick = tickAt(1, 12 * 60);
    Object.assign(training, calendarAt(training.tick));
    expect(planRest(training, 'night')).toEqual({ ok: false, reason: 'lesson' });
    training.tutorial.stage = 'T03';
    // The lesson is done, so now the hour counts.
    expect(planRest(training, 'night', true)).toEqual({ ok: false, reason: 'tooEarly' });
    expect(planRest(training, 'nap')).toEqual({ ok: false, reason: 'tooEarly' });
  });

  it('waits for the evening only on a training day whose lesson is done', () => {
    const training = sliceGame();
    training.tutorial.stage = 'T03';
    training.tick = tickAt(1, 9 * 60);
    Object.assign(training, calendarAt(training.tick));
    expect(planRest(training, 'evening')).toEqual({ ok: false, reason: 'lesson' });
    // Whoever is wide awake may wait as well. Only a night needs its hour.
    training.player.energy = 100;
    expect(planRest(training, 'evening', true)).toMatchObject({
      ok: true,
      start: training.tick,
      end: tickAt(1, 20 * 60),
    });
    training.tutorial.stage = 'T02';
    expect(planRest(training, 'evening', true)).toEqual({ ok: false, reason: 'lesson' });
    // In the evening there is nothing left to wait for.
    training.tutorial.stage = 'T03';
    training.tick = tickAt(1, 20 * 60);
    Object.assign(training, calendarAt(training.tick));
    expect(planRest(training, 'evening', true)).toEqual({ ok: false, reason: 'lesson' });
    expect(planRest(freeAt(4, 12 * 60), 'evening', true)).toEqual({ ok: false, reason: 'lesson' });
  });

  it('refuses a kind of rest that does not exist', () => {
    const state = freeAt(4, 21 * 60);
    expect(planRest(state, 'forever' as RestMode)).toEqual({ ok: false, reason: 'unsafe' });
  });

  it('limits a tutorial nap to 20:00 without crossing dawn', () => {
    const state = sliceGame();
    state.player.energy = 10;
    state.tick = tickAt(1, 19 * 60);
    Object.assign(state, calendarAt(state.tick));
    expect(planRest(state, 'nap')).toMatchObject({ ok: true, end: tickAt(1, 20 * 60) });
  });
});
