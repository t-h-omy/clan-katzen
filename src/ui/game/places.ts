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
/** With the distance, or with its zone, or with the first zone on the way there. */
export function leadText(
  atlas: Atlas,
  { lead, via, distance }: Pick<PlayView, 'lead' | 'via' | 'distance'>,
): string {
  if (!lead) return '';
  const place = leadName(atlas, lead);
  const isZone = (lead.place ?? lead.npc ?? lead.prey) === undefined;
  if (via && !(isZone && via === lead.zone)) {
    return text(via === lead.zone ? 'hud.goalIn' : 'hud.goalVia', { place, zone: zoneName(via) });
  }
  return distance > 1
    ? text('hud.goal', { place, tiles: distance })
    : text('hud.goalNear', { place });
}

export { knownZones } from '../../game/core/tracking.ts';
