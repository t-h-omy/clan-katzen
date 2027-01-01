import { describe, expect, it } from 'vitest';
import { Accumulator, calendarAt, isNight, quantize, tickAt } from '../../src/game/core/clock.ts';
import { allocateId, allocateQuestId, idSequence } from '../../src/game/core/ids.ts';
import { Leases } from '../../src/game/core/leases.ts';
import {
  chance,
  nextWord,
  pickWeighted,
  sample,
  seedStreams,
  STREAMS,
} from '../../src/game/core/rng.ts';

describe('rng', () => {
  it('follows the xorshift32 reference sequence', () => {
    expect(nextWord(1)).toBe(270_369);
    expect(nextWord(270_369)).toBe(67_634_689);
  });

  it('keeps streams apart and never seeds zero', () => {
    const rng = seedStreams(41);
    const before = { ...rng };
    sample(rng, 'prey');
    expect(rng).toEqual({ ...before, prey: nextWord(before.prey) });
    expect(new Set(Object.values(before)).size).toBe(STREAMS.length);
    expect(seedStreams(0x9e3779b9).world).toBe(1);
  });

  it('treats probability bounds as never and always', () => {
    const rng = seedStreams(41);
    for (let i = 0; i < 200; i += 1) {
      expect(chance(rng, 'world', 0)).toBe(false);
      expect(chance(rng, 'world', 1)).toBe(true);
    }
  });

  it('picks independently of key order and skips zero weights', () => {
    const a = seedStreams(7);
    const b = seedStreams(7);
    for (let i = 0; i < 200; i += 1) {
      const pick = pickWeighted(a, 'npc', { vole: 1, mouse: 2, frog: 0 });
      expect(pick).toBe(pickWeighted(b, 'npc', { frog: 0, mouse: 2, vole: 1 }));
      expect(pick).not.toBe('frog');
    }
    expect(() => pickWeighted(a, 'npc', { frog: 0 })).toThrow(RangeError);
  });
});

describe('clock', () => {
  it.each([
    [0, 1, 360, 'newleaf'],
    [13_499, 1, 1439, 'newleaf'],
    [13_500, 1, 0, 'newleaf'],
    [17_999, 1, 359, 'newleaf'],
    [18_000, 2, 360, 'newleaf'],
    [180_000, 11, 360, 'greenleaf'],
    [720_000, 41, 360, 'newleaf'],
  ])('reads tick %i as day %i minute %i in %s', (tick, day, minuteOfDay, season) => {
    expect(calendarAt(tick)).toEqual({ day, minuteOfDay, season });
  });

  it('finds the first tick of every minute', () => {
    for (let minute = 0; minute < 1440; minute += 1) {
      const tick = tickAt(3, minute);
      expect(calendarAt(tick)).toMatchObject({ day: 3, minuteOfDay: minute });
      if (minute !== 360) expect(calendarAt(tick - 1).minuteOfDay).not.toBe(minute);
    }
  });

  it('calls it night from eight in the evening until five in the morning', () => {
    const hours = Array.from({ length: 24 }, (_, hour) => hour).filter((h) => isNight(h * 60));
    expect(hours).toEqual([0, 1, 2, 3, 4, 20, 21, 22, 23]);
    expect([isNight(299), isNight(300), isNight(1199)]).toEqual([true, false, false]);
  });

  it('rounds positions with ties upward', () => {
    expect(quantize(0.0000005)).toBe(0.000001);
    expect(quantize(-0.0000005)).toBeCloseTo(0, 10);
  });

  it('caps catch-up and keeps the fraction', () => {
    const accumulator = new Accumulator();
    const run = () => true;
    expect(accumulator.advance(30, run)).toBe(0);
    expect(accumulator.advance(30, run)).toBe(1);
    expect(accumulator.fraction).toBeCloseTo(0.2);
    expect(accumulator.advance(10_000, run)).toBe(5);
    expect(accumulator.fraction).toBeCloseTo(0.2);
  });

  it('stops catching up when a step pauses the game', () => {
    const accumulator = new Accumulator();
    expect(accumulator.advance(250, () => false)).toBe(1);
    expect(accumulator.fraction).toBe(0);
  });
});

describe('ids', () => {
  it('shares one rising counter across kinds', () => {
    const source = { nextId: 1 };
    expect(allocateId(source, 'prey')).toBe('prey/1');
    expect(allocateQuestId(source, 'D01', 4)).toBe('D01/4/2');
    expect(source.nextId).toBe(3);
    expect(idSequence('D01/4/2')).toBe(2);
    expect(idSequence('player')).toBeUndefined();
  });
});

describe('leases', () => {
  it('resumes only after the last owner releases', () => {
    const leases = new Leases();
    expect(leases.apply({ type: 'acquire', owner: 'menu', reason: 'user' })).toBe(true);
    expect(leases.apply({ type: 'acquire', owner: 'tab', reason: 'background' })).toBe(true);
    expect(leases.apply({ type: 'acquire', owner: 'tab', reason: 'background' })).toBe(false);
    expect(leases.top).toBe('tab');
    leases.apply({ type: 'release', owner: 'menu' });
    expect(leases.paused).toBe(true);
    leases.apply({ type: 'release', owner: 'tab' });
    expect(leases.paused).toBe(false);
    expect(leases.apply({ type: 'release', owner: 'tab' })).toBe(false);
  });
});
