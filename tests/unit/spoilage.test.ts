import { describe, expect, it } from 'vitest';
import type { SpoilageReceipt } from '../../src/game/systems/spoilage.ts';
import { spoilPresentOwners } from '../../src/game/systems/spoilage.ts';
import { sliceGame } from '../fixtures/game.ts';

const wasted = (receipts: readonly SpoilageReceipt[]) =>
  receipts.reduce((sum, { item }) => sum + item.remainingPortions, 0);

describe('spoilage across present owners', () => {
  it('removes expired portions in bag, pile and unvisited zones exactly once', () => {
    const state = sliceGame();
    const bagItem = state.freshKill.pop();
    const groundItem = state.freshKill.pop();
    const newItem = state.freshKill.pop();
    if (!bagItem || !groundItem || !newItem) throw new Error('fixture incomplete');
    state.player.prey.push({ ...bagItem, remainingPortions: 1 });
    state.world.zones.pine.ground.push({ item: groundItem, pos: { zone: 'pine', x: 10, y: 10 } });
    state.world.zones.sand.ground.push({
      item: { ...newItem, caughtAtTick: 18000, spoilAtTick: 54000 },
      pos: { zone: 'sand', x: 11, y: 12 },
    });
    const snapshot = structuredClone(state);
    expect(spoilPresentOwners(state, 35999).receipts).toEqual([]);
    const result = spoilPresentOwners(state, 36000);
    expect(result.state.player.prey).toEqual([]);
    expect(result.state.freshKill).toEqual([]);
    expect(result.state.world.zones.pine.ground).toEqual([]);
    expect(result.state.world.zones.sand.ground).toEqual(state.world.zones.sand.ground);
    expect(result.receipts).toHaveLength(13);
    expect(wasted(result.receipts.filter(({ owner }) => owner.kind === 'pile'))).toBe(14);
    expect(result.receipts[0]).toEqual({ owner: { kind: 'bag' }, item: state.player.prey[0] });
    expect(result.receipts.at(-1)).toEqual({
      owner: { kind: 'ground', zone: 'pine' },
      item: groundItem,
    });
    expect(wasted(result.receipts)).toBe(17);
    expect(state).toEqual(snapshot);
    expect(spoilPresentOwners(result.state, 36000).receipts).toEqual([]);
  });

  it('rejects duplicate item ownership before making a change', () => {
    const state = sliceGame();
    const item = state.freshKill[0];
    if (!item) throw new Error('fixture incomplete');
    state.player.prey.push(item);
    const snapshot = structuredClone(state);
    expect(() => spoilPresentOwners(state, 36000)).toThrow('more than one owner');
    expect(state).toEqual(snapshot);
  });

  it('does not mistake distinct pieces with a shared origin for duplicates', () => {
    const state = sliceGame();
    const first = state.freshKill.pop();
    const second = state.freshKill.pop();
    if (!first || !second) throw new Error('fixture incomplete');
    first.remainingPortions = 1;
    second.remainingPortions = 1;
    second.rootCatchId = first.rootCatchId;
    state.player.prey.push(first);
    state.freshKill.push(second);
    const result = spoilPresentOwners(state, 36000);
    expect(result.receipts).toHaveLength(14);
    expect(wasted(result.receipts)).toBe(18);
    expect(
      result.receipts.filter(({ item }) => item.rootCatchId === first.rootCatchId),
    ).toHaveLength(2);
  });

  it.each([Number.NaN, Infinity, -1, 0.5])('rejects invalid time %s without mutation', (tick) => {
    const state = sliceGame();
    const snapshot = structuredClone(state);
    expect(() => spoilPresentOwners(state, tick)).toThrow('Invalid food time');
    expect(state).toEqual(snapshot);
  });
});
