import type { TextKey } from '../../game/content/de.ts';
import { text } from '../../game/content/de.ts';
import type { Id } from '../../game/core/ids.ts';
import type { ZoneId } from '../../game/core/state.ts';
import type { Atlas, Goal, PlayView } from './port.ts';

export const zoneName = (zone: ZoneId): string => text(`zone.${zone}`);

export function placeOf({ pois }: Atlas, id: Id) {
  const place = pois.find((poi) => poi.id === id);
  if (!place) throw new Error(`Missing place ${id}`);
  // The content check guarantees both texts.
  return {
    ...place,
    name: text(place.labelKey as TextKey),
    about: text(place.textKey as TextKey),
  };
}
export const goalName = (atlas: Atlas, { zone, place }: Goal): string =>
  place ? placeOf(atlas, place).name : zoneName(zone);

/** Visited zones and those behind their passages. */
export function knownZones(atlas: Atlas, zones: PlayView['zones']): Set<ZoneId> {
  const known = atlas.zones.filter(({ id }) => zones[id].visited);
  return new Set(known.flatMap(({ id, edges }) => [id, ...edges]));
}
