import type { GameplaySettings } from '../core/state.ts';
import type { ModalRule } from './session.ts';

/** GDD §17.1: difficulty and aids belong to the game and can change at any time. */
export const settings: ModalRule = (state, command) => {
  if (command.type !== 'SetGameplay') return undefined;
  const { options } = command;
  const keys = Object.keys(options) as (keyof GameplaySettings)[];
  if (keys.every((key) => options[key] === state.settings[key])) return undefined;
  return {
    patch: { settings: { ...options } },
    facts: [{ type: 'settingsChanged', actor: 'player', payload: { options } }],
  };
};
