import { describe, expect, it } from 'vitest';
import { checkState } from '../../src/game/core/check-state.ts';
import type { GameState } from '../../src/game/core/state.ts';
import { rulesForState, sliceGame } from '../fixtures/game.ts';

const problemsAfter = (change: (state: GameState) => void) => {
  const state = sliceGame();
  change(state);
  const result = checkState(state, rulesForState);
  return result.ok ? [] : result.problems;
};

describe('checkState', () => {
  it('accepts a new game, also after a JSON round trip', () => {
    const state = sliceGame();
    expect(checkState(state, rulesForState)).toEqual({ ok: true, state });
    const parsed: unknown = JSON.parse(JSON.stringify(state));
    expect(checkState(parsed, rulesForState)).toEqual({ ok: true, state });
  });

  it('starts with 14 pieces and 20 portions', () => {
    const { freshKill } = sliceGame();
    expect(freshKill).toHaveLength(14);
    expect(freshKill.reduce((sum, { remainingPortions }) => sum + remainingPortions, 0)).toBe(20);
  });

  it.each<[string, (state: GameState) => void, string]>([
    ['not a number', (s) => void (s.player.hp = Number.NaN), 'state.player.hp'],
    ['unknown field', (s) => void Object.assign(s.player, { hat: 1 }), 'state.player.hat'],
    ['missing field', (s) => void Reflect.deleteProperty(s, 'weather'), 'state.weather'],
    ['unknown option', (s) => void Object.assign(s, { weather: 'hail' }), 'state.weather'],
    ['zero seed', (s) => void (s.rng.prey = 0), 'state.rng.prey'],
    ['wrong day', (s) => void (s.day = 2), 'day'],
    [
      'outside counter in camp',
      (s) => void (s.world.outsideSinceStep = 0),
      'world.outsideSinceStep',
    ],
    [
      'outside counter in the future',
      (s) => {
        s.player.pos.zone = 'sand';
        s.world.outsideSinceStep = 1;
      },
      'world.outsideSinceStep',
    ],
    ['name and rank', (s) => void (s.player.rank = 'warrior'), 'player.currentName'],
    ['out of zone', (s) => void (s.player.pos.x = 60), 'player.pos'],
    ['reused ID', (s) => void s.player.prey.push(...s.freshKill.slice(0, 1)), 'freshKill.0'],
    [
      'place found twice',
      (s) => void s.world.discoveries.push('highRock', 'highRock'),
      'world.discoveries',
    ],
    ['unknown place', (s) => void s.world.discoveries.push('moon'), 'world.discoveries'],
    ['future ID', (s) => void (s.world.nextId = 3), 'freshKill.2'],
    [
      'too many portions',
      (s) => {
        const [first] = s.freshKill;
        if (first) first.remainingPortions = 2;
      },
      'freshKill.0',
    ],
    [
      'unknown quest',
      (s) => {
        s.quests['X'] = {
          id: 'X',
          defId: 'X',
          status: 'active',
          stepIndex: 0,
          objectives: {},
          bindings: {},
          choices: {},
          processedEventIds: [],
        };
      },
      'quests.X',
    ],
  ])('rejects %s', (_, change, path) => {
    const problems = problemsAfter(change);
    expect(problems.some((problem) => problem.startsWith(`${path}: `))).toBe(true);
  });

  it.each([null, [], 'x', {}])('rejects %j without throwing', (value) => {
    expect(checkState(value, rulesForState).ok).toBe(false);
  });
});
