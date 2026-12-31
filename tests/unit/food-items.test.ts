import { describe, expect, it } from 'vitest';
import type { PreyItem, PreyKind } from '../../src/game/core/state.ts';
import {
  consumeOldest,
  depositPieces,
  separateSpoiled,
} from '../../src/game/systems/food-items.ts';

const counts: Record<PreyKind, number> = {
  mouse: 1,
  vole: 1,
  squirrel: 2,
  thrush: 2,
  sparrow: 1,
  rabbit: 3,
  frog: 1,
  shrew: 1,
};
const item = (
  id: string,
  kind: PreyKind,
  remainingPortions: number,
  caughtAtTick = 0,
  spoilAtTick = 100,
): PreyItem => ({
  id,
  kind,
  remainingPortions,
  caughtAtTick,
  spoilAtTick,
  rootCatchId: id,
  source: 'player',
  actorId: 'player',
});
const total = (items: readonly PreyItem[]) =>
  items.reduce((sum, entry) => sum + entry.remainingPortions, 0);

describe('food piece primitives', () => {
  it('deposits intact pieces before partly eaten ones without losing contents', () => {
    const partial = item('prey/1', 'rabbit', 1);
    const large = item('prey/2', 'rabbit', 3);
    const small = item('prey/3', 'mouse', 1);
    const bag = [partial, large, small];
    const pile = [item('prey/4', 'squirrel', 2)];
    const original = structuredClone({ bag, pile });
    const result = depositPieces(bag, pile, 5, counts, 0);
    expect(result.accepted).toEqual([large]);
    expect(result.pile).toEqual([...pile, large]);
    expect({ bag, pile }).toEqual(original);
  });

  it('skips non-fitting and expired pieces and keeps their original order', () => {
    const big = item('prey/1', 'rabbit', 3, 0, 101);
    const stale = item('prey/2', 'mouse', 1, 0, 100);
    const mouse = item('prey/3', 'mouse', 1);
    expect(depositPieces([big, stale, mouse], [], 1, counts, 100)).toEqual({
      pile: [],
      accepted: [],
    });
    const freshMouse = { ...mouse, spoilAtTick: 101 };
    const next = depositPieces([big, stale, freshMouse], [], 1, counts, 100);
    expect(next.accepted).toEqual([freshMouse]);
  });

  it('consumes fresh prey by expiry, catch time and then ID', () => {
    const late = item('prey/1', 'mouse', 1, 0, 300);
    const older = item('prey/3', 'squirrel', 2, 1, 200);
    const tie = item('prey/2', 'squirrel', 2, 1, 200);
    const recent = item('prey/4', 'mouse', 1, 2, 200);
    const stale = item('prey/5', 'mouse', 1, 0, 100);
    const pile = [late, older, recent, stale, tie];
    const first = consumeOldest(pile, 100);
    expect(first.consumed).toBe('prey/2');
    expect(first.pile.find((entry) => entry.id === 'prey/2')).toEqual({
      ...tie,
      remainingPortions: 1,
    });
    expect(total(first.pile)).toBe(total(pile) - 1);
    const second = consumeOldest(first.pile, 100);
    expect(second.consumed).toBe('prey/2');
    expect(second.pile.some((entry) => entry.id === 'prey/2')).toBe(false);
    expect(consumeOldest(second.pile, 100).consumed).toBe('prey/3');
  });

  it('does not consume when only expired items remain', () => {
    const stale = item('prey/1', 'mouse', 1, 0, 100);
    expect(consumeOldest([stale], 100)).toEqual({ pile: [stale], consumed: undefined });
  });

  it('orders equal-time instance IDs by their numeric sequence', () => {
    const later = item('prey/10', 'mouse', 1);
    const earlier = item('prey/2', 'mouse', 1);
    expect(consumeOldest([later, earlier], 0).consumed).toBe('prey/2');
  });

  it('eats what was caught first, whatever the numbers of the IDs say', () => {
    // A split piece gets a new number but keeps the time of its catch.
    const split = item('prey/9', 'rabbit', 1, 10, 200);
    const later = item('prey/3', 'mouse', 1, 20, 200);
    expect(consumeOldest([later, split], 100).consumed).toBe('prey/9');
  });

  it('separates spoilage exactly at its boundary', () => {
    const old = item('prey/1', 'rabbit', 2, 0, 100);
    const newPrey = item('prey/2', 'squirrel', 2, 0, 101);
    const before = [old, newPrey];
    expect(separateSpoiled(before, 99)).toEqual({ fresh: before, spoiled: [] });
    expect(separateSpoiled(before, 100)).toEqual({ fresh: [newPrey], spoiled: [old] });
    expect(before).toEqual([old, newPrey]);
  });

  it('expires day-one prey at the start of day three', () => {
    const old = item('prey/1', 'rabbit', 2, 0, 36000);
    const newer = item('prey/2', 'squirrel', 2, 18000, 54000);
    expect(separateSpoiled([old, newer], 35999).spoiled).toEqual([]);
    const atDawn = separateSpoiled([old, newer], 36000);
    expect(atDawn).toEqual({ fresh: [newer], spoiled: [old] });
    expect(separateSpoiled(atDawn.fresh, 36000).spoiled).toEqual([]);
    expect(consumeOldest([old, newer], 36000).consumed).toBe('prey/2');
  });

  it.each([Number.NaN, Infinity, -1, 0.5])('rejects invalid time %s', (tick) => {
    expect(() => separateSpoiled([], tick)).toThrow('Invalid food time');
    expect(() => consumeOldest([], tick)).toThrow('Invalid food time');
    expect(() => depositPieces([], [], 40, counts, tick)).toThrow('Invalid food time');
  });

  it.each([Number.NaN, Infinity, -1, 0.5])('rejects invalid pile capacity %s', (capacity) => {
    expect(() => depositPieces([], [], capacity, counts, 0)).toThrow('Invalid pile capacity');
  });

  it('refuses duplicate IDs instead of duplicating transfers or withdrawals', () => {
    const piece = item('prey/1', 'rabbit', 3);
    const copy = { ...piece };
    expect(() => depositPieces([piece], [copy], 40, counts, 0)).toThrow('more than one owner');
    expect(() => consumeOldest([piece, copy], 0)).toThrow('more than one owner');
    expect(() => separateSpoiled([piece, copy], 100)).toThrow('more than one owner');
  });

  it('allows distinct split items that share a catch origin', () => {
    const first = item('prey/1', 'squirrel', 1);
    const second = { ...item('prey/2', 'squirrel', 1), rootCatchId: first.rootCatchId };
    expect(depositPieces([first, second], [], 40, counts, 0).accepted).toEqual([first, second]);
    expect(consumeOldest([second, first], 0).consumed).toBe(first.id);
    expect(separateSpoiled([first, second], 100).spoiled).toEqual([first, second]);
  });
});
