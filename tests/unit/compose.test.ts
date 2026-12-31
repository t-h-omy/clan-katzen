import { describe, expect, it } from 'vitest';
import type { GameState } from '../../src/game/core/state.ts';
import { firstOf, inOrder } from '../../src/game/systems/compose.ts';
import type { Change } from '../../src/game/systems/session.ts';
import { sliceGame } from '../fixtures/game.ts';

type Rule = (state: Readonly<GameState>, input: number) => Change | undefined;
const fact = (day: number) => ({ type: 'dayOpened', actor: 'world', payload: { day } }) as const;
const add: Rule = ({ herbStock }, amount) => ({
  patch: { herbStock: herbStock + amount },
  facts: [fact(herbStock)],
});
const nothing: Rule = () => undefined;

describe('rules one after another', () => {
  it('let each see what those before it have changed', () => {
    const state = sliceGame();
    const before = structuredClone(state);
    const change = inOrder(add, nothing, add)(state, 2);
    expect(change?.patch?.herbStock).toBe(state.herbStock + 4);
    expect(change?.facts).toEqual([fact(state.herbStock), fact(state.herbStock + 2)]);
    expect(state).toEqual(before);
  });

  it('change nothing if none of them does', () => {
    expect(inOrder(nothing, nothing)(sliceGame(), 1)).toBeUndefined();
    expect(inOrder<number>()(sliceGame(), 1)).toBeUndefined();
  });

  it('keep facts that change nothing', () => {
    const tell: Rule = (_, day) => ({ patch: {}, facts: [fact(day)] });
    expect(inOrder(nothing, tell)(sliceGame(), 3)?.facts).toEqual([fact(3)]);
  });
});

describe('the first rule that accepts', () => {
  it('answers alone', () => {
    const state = sliceGame();
    const double: Rule = (now, amount) => add(now, amount * 2);
    expect(firstOf(nothing, add, double)(state, 1)?.patch).toEqual({
      herbStock: state.herbStock + 1,
    });
    expect(firstOf(nothing, nothing)(state, 1)).toBeUndefined();
  });
});
