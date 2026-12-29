import type { Place } from '../core/content.ts';
import type { Phase } from './session.ts';

/** Places are found by coming near them. Nothing has to be confirmed. */
export function createDiscovery(places: readonly Place[], range: number): Phase {
  return ({ player, world }) => {
    const found = places
      .filter(
        ({ id, zone, x, y }) =>
          zone === player.pos.zone &&
          (x - player.pos.x) ** 2 + (y - player.pos.y) ** 2 <= range * range &&
          !world.discoveries.includes(id),
      )
      .map(({ id }) => id);
    if (found.length === 0) return undefined;
    return {
      patch: { world: { ...world, discoveries: [...world.discoveries, ...found] } },
      facts: found.map((place) => ({
        type: 'placeFound' as const,
        actor: 'player',
        payload: { place },
      })),
    };
  };
}
