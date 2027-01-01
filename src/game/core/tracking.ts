import type { ContentPack } from './content.ts';
import type { GameState, MapTarget, ZoneState, ZoneId } from './state.ts';

/** The first day stays in the camp and the training hollow. */
export const isOpenZone = ({ tutorial }: Readonly<GameState>, zone: ZoneId): boolean =>
  !['T01', 'T02', 'T03'].includes(tutorial.stage) || zone === 'camp' || zone === 'sand';

/** Where the player has been. */
export type Visits = Readonly<Record<ZoneId, Pick<ZoneState, 'visited'>>>;

/** Visited zones and those behind their passages. */
export function knownZones(atlas: Pick<ContentPack, 'zones'>, zones: Visits): Set<ZoneId> {
  const known = atlas.zones.filter(({ id }) => zones[id].visited);
  return new Set(known.flatMap(({ id, edges }) => [id, ...edges]));
}

/** Both saved and newly chosen destinations must be available on the map. */
export function canTrack(
  state: Readonly<GameState>,
  { zone, place }: MapTarget,
  atlas: Pick<ContentPack, 'zones' | 'pois'>,
): boolean {
  if (!isOpenZone(state, zone) || !knownZones(atlas, state.world.zones).has(zone)) return false;
  if (place === undefined) return zone !== state.player.pos.zone;
  return (
    state.world.discoveries.includes(place) &&
    atlas.pois.some((poi) => poi.id === place && poi.zone === zone)
  );
}
