import { portionsOf } from '../core/ledger.ts';
import type { GameState, SaveReason } from '../core/state.ts';

/** Hunger stilled by one portion, as in the balance data. A test compares them. */
export const PER_PORTION = 40;

/**
 * A starving cat has to eat first. A critical one needs a protected tutorial or
 * all it takes to recover in camp, where the food in reach counts as eaten. The
 * margins allow at least an hour of healing on every profile. The ration of the
 * healer is left out: once it is eaten, the same rule holds without it.
 */
export const canSaveVitals = ({ player, tutorial, freshKill }: Readonly<GameState>): boolean => {
  if (player.hp <= 0 || player.hunger <= 0) return false;
  if (player.hp >= 25 || tutorial.stage !== 'done') return true;
  const food = portionsOf(player.prey) + portionsOf(freshKill);
  return (
    player.pos.zone === 'camp' && player.hunger + food * PER_PORTION >= 60 && player.energy >= 35
  );
};

/** Saving by hand needs the safety of the camp. In the middle of a jump nothing is saved. */
export const canSaveByHand = (state: Readonly<GameState>): boolean =>
  state.player.pos.zone === 'camp' && !state.player.action && canSaveVitals(state);

/**
 * GDD §18.1: a new day saves outside as well once it is safe, a camp return or
 * a save by hand only in camp. One snapshot serves all reasons, so one that may
 * save here is enough, and a failed camp save never holds back the new day. Hazards
 * and combat must join the guard that already waits for the end of a jump.
 */
export const canCheckpoint = (
  state: Readonly<GameState>,
  reasons: readonly SaveReason[],
): boolean =>
  reasons.length > 0 &&
  !state.player.action &&
  (reasons.every((reason) => reason === 'manual' || reason === 'return')
    ? canSaveByHand(state)
    : canSaveVitals(state));
