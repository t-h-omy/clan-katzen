import type { TextKey } from '../../game/content/de.ts';
import { text } from '../../game/content/de.ts';
import type { Id } from '../../game/core/ids.ts';
import type { ZoneId } from '../../game/core/state.ts';
import { catOf } from './cats.ts';
import type { Atlas, Goal, Lead, PlayView } from './port.ts';
import { thingName } from './things.tsx';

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

/** What the arrow leads to, a place, a zone, a cat or prey. */
export function leadName(atlas: Atlas, { npc, prey, ...goal }: Lead): string {
  if (npc !== undefined) return catOf(atlas, npc).name;
  return prey === undefined ? goalName(atlas, goal) : thingName(prey);
}
/**
 * Where the arrow leads and how far that is. Elsewhere its zone or the first one on the way
 * there stands instead of the distance, as a part of the place.
 */
export function leadOf(
  atlas: Atlas,
  { lead, via, distance }: Pick<PlayView, 'lead' | 'via' | 'distance'>,
): { place: string; far: string } {
  if (!lead) return { place: '', far: '' };
  const place = leadName(atlas, lead);
  const isZone = (lead.place ?? lead.npc ?? lead.prey) === undefined;
  if (via && !(isZone && via === lead.zone)) {
    const key = via === lead.zone ? 'hud.goalIn' : 'hud.goalVia';
    return { place: text(key, { place, zone: zoneName(via) }), far: '' };
  }
  return {
    place,
    far: distance > 1 ? text('hud.goalFar', { tiles: distance }) : text('hud.goalNear'),
  };
}

export { knownZones } from '../../game/core/tracking.ts';
