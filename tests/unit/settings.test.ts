import { expect, it } from 'vitest';
import { settings } from '../../src/game/systems/settings.ts';
import { sliceGame } from '../fixtures/game.ts';

it('changes the aids of the game once, and says nothing if they are the same', () => {
  const state = sliceGame();
  const before = structuredClone(state);
  const options = { ...state.settings, huntAssist: !state.settings.huntAssist };
  const change = settings(state, { type: 'SetGameplay', options });
  expect(change).toEqual({
    patch: { settings: options },
    facts: [{ type: 'settingsChanged', actor: 'player', payload: { options } }],
  });
  expect(state).toEqual(before);
  const now = { ...state, ...change?.patch };
  expect(settings(now, { type: 'SetGameplay', options: { ...options } })).toBeUndefined();
  expect(settings(state, { type: 'Save' })).toBeUndefined();
});
