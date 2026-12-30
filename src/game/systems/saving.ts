import type { GameState } from '../core/state.ts';

/** A checkpoint at zero hunger could lock the player into repeated starvation. */
export const canSaveVitals = ({ player }: Readonly<GameState>): boolean =>
  player.hp > 0 && player.hunger > 0;

/** Saving by hand needs the safety of the camp. */
export const canSaveByHand = (state: Readonly<GameState>): boolean =>
  state.player.pos.zone === 'camp' && canSaveVitals(state);
