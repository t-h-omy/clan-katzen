import type { ContentPack } from '../core/content.ts';
import type { MapTarget, Position, WorldState } from '../core/state.ts';
import { canTrack } from '../core/tracking.ts';
import type { Change, Rules } from './session.ts';

function changeTarget(current: WorldState, target: MapTarget | undefined): Change {
  const world = { ...current };
  if (target) {
    const { zone, place } = target;
    world.target = place === undefined ? { zone } : { zone, place };
  } else delete world.target;
  return {
    patch: { world },
    facts: [{ type: 'trackingChanged', actor: 'player', payload: { target: world.target } }],
  };
}

/** Set or cleared on the paused map or by a command of a step. Arriving clears it as well. */
export function createTracking(
  atlas: Pick<ContentPack, 'zones' | 'pois'>,
  range: number,
): Required<Pick<Rules, 'modal' | 'cleanup'>> {
  const isReached = ({ zone, place }: MapTarget, pos: Position) => {
    if (zone !== pos.zone) return false;
    if (place === undefined) return true;
    const poi = atlas.pois.find(({ id }) => id === place);
    return poi !== undefined && (poi.x - pos.x) ** 2 + (poi.y - pos.y) ** 2 <= range ** 2;
  };
  return {
    modal(state, command) {
      if (command.type !== 'Track') return;
      const { target } = command;
      if (target && !canTrack(state, target, atlas)) return;
      return changeTarget(state.world, target);
    },
    cleanup(state, { commands }) {
      const { world, player } = state;
      let { target } = world;
      for (const command of commands) {
        if (command.type !== 'Track') continue;
        const { target: next } = command;
        const isLegal = !next || (canTrack(state, next, atlas) && !isReached(next, player.pos));
        if (isLegal) target = next;
      }
      if (target && isReached(target, player.pos)) target = undefined;
      const isSame = target?.zone === world.target?.zone && target?.place === world.target?.place;
      return isSame ? undefined : changeTarget(world, target);
    },
  };
}
