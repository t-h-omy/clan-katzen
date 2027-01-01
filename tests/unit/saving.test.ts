import { describe, expect, it } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import { TICKS_PER_HOUR } from '../../src/game/core/clock.ts';
import type { SaveReason } from '../../src/game/core/state.ts';
import { DIFFICULTIES, WEATHERS } from '../../src/game/core/state.ts';
import { integrateNeeds } from '../../src/game/systems/needs.ts';
import {
  canCheckpoint,
  canSaveByHand,
  canSaveVitals,
  PER_PORTION,
} from '../../src/game/systems/saving.ts';
import { createSession } from '../../src/game/systems/session.ts';
import { caught, freeGame, sliceGame } from '../fixtures/game.ts';

describe('checkpoint safety', () => {
  it('refuses critical health without proven recovery and permits a retry after recovery', () => {
    const state = sliceGame();
    state.tutorial.stage = 'done';
    state.player.hp = 24;
    state.player.hunger = 20;
    state.freshKill = [];
    expect(canSaveByHand(state)).toBe(false);
    const session = createSession(state, {}, 1);
    expect(session.capture(['return'])).toEqual({ ok: false, reason: 'illegal' });
    state.player.hp = 25;
    expect(canSaveByHand(state)).toBe(true);
    session.dispose();
  });

  it('allows the protected tutorial but never permits death or zero hunger', () => {
    const state = sliceGame();
    state.player.hp = 1;
    expect(canSaveVitals(state)).toBe(true);
    state.player.hunger = 0;
    expect(canSaveVitals(state)).toBe(false);
    state.player.hp = 0;
    state.player.hunger = 90;
    expect(canSaveVitals(state)).toBe(false);
  });

  it.each<[SaveReason[], boolean, boolean]>([
    [['day'], true, true],
    [['return'], true, false],
    [['manual'], true, false],
    [['return', 'manual'], true, false],
    // One snapshot serves all, so a leftover camp save never blocks the new day.
    [['day', 'return', 'manual'], true, true],
    [[], false, false],
  ])('allows %j in camp: %s, outside: %s', (reasons, inCamp, outside) => {
    const state = sliceGame();
    state.tutorial.stage = 'done';
    expect(canCheckpoint(state, reasons)).toBe(inCamp);
    state.player.pos.zone = 'sand';
    expect(canCheckpoint(state, reasons)).toBe(outside);
    // Critical vitals always win, and the session checks the same rule.
    state.player.hunger = 0;
    expect(canCheckpoint(state, reasons)).toBe(false);
    expect(createSession(state, {}, 1).capture(reasons)).toEqual({ ok: false, reason: 'illegal' });
  });

  it('waits for the end of a jump or a drink, for every reason', () => {
    const state = sliceGame();
    state.player.action = { kind: 'drink', startStep: 0 };
    expect(canSaveByHand(state)).toBe(false);
    for (const reason of ['day', 'return', 'manual', 'tutorial'] as const) {
      expect(canCheckpoint(state, [reason])).toBe(false);
    }
    delete state.player.action;
    expect(canSaveByHand(state)).toBe(true);
    expect(canCheckpoint(state, ['tutorial'])).toBe(true);
  });

  it('requires camp for the critical-health recovery exception', () => {
    const state = sliceGame();
    state.tutorial.stage = 'done';
    Object.assign(state.player, { hp: 1, hunger: 60, energy: 35 });
    expect(canSaveVitals(state)).toBe(true);
    state.player.pos.zone = 'sand';
    expect(canSaveVitals(state)).toBe(false);
    state.player.pos.zone = 'camp';
    state.player.energy = 34.99;
    expect(canSaveVitals(state)).toBe(false);
    state.player.energy = 35;
    state.player.hunger = 59.99;
    state.freshKill = [];
    expect(canSaveVitals(state)).toBe(false);
  });

  it('counts the food in the bag and in the pile as recovery, but only in camp', () => {
    expect(PER_PORTION).toBe(balance.needs.hungerPerPortion);
    const state = freeGame(4, 12 * 60);
    Object.assign(state.player, { hp: 1, hunger: 20, energy: 35 });
    state.freshKill = [];
    expect(canSaveVitals(state)).toBe(false);
    const mouse = caught(state);
    state.freshKill = [mouse];
    expect(canSaveVitals(state)).toBe(true);
    state.player.hunger = 19.99;
    expect(canSaveVitals(state)).toBe(false);
    state.player.prey = [caught(state)];
    expect(canSaveVitals(state)).toBe(true);
    state.player.pos.zone = 'sand';
    expect(canSaveVitals(state)).toBe(false);
    // Starving comes first. After a meal the same state may be saved.
    Object.assign(state.player, { hunger: 0, pos: { ...state.player.pos, zone: 'camp' } });
    expect(canSaveVitals(state)).toBe(false);
  });

  it.each(
    DIFFICULTIES.flatMap((difficulty) => WEATHERS.map((weather) => [difficulty, weather] as const)),
  )('proves an hour of safe camp recovery in %s / %s', (difficulty, weather) => {
    const state = sliceGame();
    state.tutorial.stage = 'done';
    Object.assign(state.player, { hp: 1, hunger: 60, energy: 35 });
    expect(canSaveVitals(state)).toBe(true);
    const result = integrateNeeds(
      state.player,
      TICKS_PER_HOUR,
      { activity: 'awake', weather, difficulty, safeCamp: true, tutorial: false },
      balance,
    );
    expect(result.vitals.hp).toBeGreaterThan(state.player.hp);
    expect(result.vitals.hunger).toBeGreaterThan(0);
  });
});
