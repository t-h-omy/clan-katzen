import type { ContentPack } from '../core/content.ts';
import type { MapTarget, WorldState } from '../core/state.ts';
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

/** Select or clear on the paused map. The HUD may only clear on an active step. */
export function createTracking(
  atlas: Pick<ContentPack, 'zones' | 'pois'>,
  range: number,
): Pick<Rules, 'modal' | 'cleanup'> {
  return {
    modal(state, command) {
      if (command.type !== 'Track') return;
      const { target } = command;
      if (target && !canTrack(state, target, atlas)) return;
      return changeTarget(state.world, target);
    },
    cleanup({ world, player }, { commands }) {
      const { target } = world;
      if (!target) return;
      if (commands.some((command) => command.type === 'Track'))
        return changeTarget(world, undefined);
      if (target.zone !== player.pos.zone) return;
      if (target.place) {
        const poi = atlas.pois.find(({ id }) => id === target.place);
        if (!poi || (poi.x - player.pos.x) ** 2 + (poi.y - player.pos.y) ** 2 > range ** 2) return;
      }
      return changeTarget(world, undefined);
    },
  };
}
