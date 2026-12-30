import type { GameState } from '../core/state.ts';

/**
 * Until food, hazards and emergency recovery are implemented, a critical cat
 * needs a protected tutorial or enough resources for safe camp recovery.
 * The conservative margins allow at least an hour of healing on every profile.
 */
export const canSaveVitals = ({ player, tutorial }: Readonly<GameState>): boolean => {
  if (player.hp <= 0 || player.hunger <= 0) return false;
  if (player.hp >= 25 || tutorial.stage !== 'done') return true;
  return player.pos.zone === 'camp' && player.hunger >= 60 && player.energy >= 35;
};

/** Saving by hand needs the safety of the camp. */
export const canSaveByHand = (state: Readonly<GameState>): boolean =>
  state.player.pos.zone === 'camp' && canSaveVitals(state);
