import type { GameState, SaveReason } from '../core/state.ts';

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

/**
 * GDD §18.1: a new day saves outside as well once it is safe, a camp return or
 * a save by hand only in camp. One snapshot serves all reasons, so one that may
 * save here is enough, and a failed camp save never holds back the new day.
 * Hazards, combat and actions must join this guard.
 */
export const canCheckpoint = (
  state: Readonly<GameState>,
  reasons: readonly SaveReason[],
): boolean =>
  reasons.length > 0 &&
  (reasons.every((reason) => reason === 'manual' || reason === 'return')
    ? canSaveByHand(state)
    : canSaveVitals(state));
