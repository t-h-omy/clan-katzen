import type { GameState } from '../core/state.ts';

/** Saving by hand needs the safety of the camp. */
export const canSaveByHand = ({ player }: Readonly<GameState>): boolean =>
  player.pos.zone === 'camp' && player.hp > 0;
