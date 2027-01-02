import type { ContentPack, ZoneDef } from '../game/core/content.ts';
import type { Position } from '../game/core/state.ts';
import { exitOf } from '../game/world/portals.ts';

/** Knows which zone lies behind the nearest way out, so that the picture can get ready for it. */
export function createWaysOut({
  zones,
  portals,
}: Pick<ContentPack, 'zones' | 'portals'>): (from: Position) => ZoneDef | undefined {
  const zoneOf = (id: string | undefined) => zones.find((zone) => zone.id === id);
  const exits = portals.flatMap((portal) => {
    const [zone, to] = [
      zoneOf(portal.zone),
      zoneOf(portals.find(({ id }) => id === portal.to)?.zone),
    ];
    return zone && to ? [{ zone: zone.id, ...exitOf(portal, zone), to }] : [];
  });
  return ({ zone, x, y }) => {
    let nearest = Infinity;
    let next: ZoneDef | undefined;
    for (const exit of exits) {
      const far = exit.zone === zone ? Math.hypot(exit.x - x, exit.y - y) : Infinity;
      if (far >= nearest) continue;
      nearest = far;
      next = exit.to;
    }
    return next;
  };
}
