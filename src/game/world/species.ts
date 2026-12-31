import type { Balance } from '../core/balance.ts';
import type { Calendar } from '../core/clock.ts';
import type { ActivityWindow, PreyDef } from '../core/content.ts';
import type { Weather, ZoneId } from '../core/state.ts';

/** What decides which animals are about. */
export interface Outdoors extends Pick<Calendar, 'minuteOfDay' | 'season'> {
  weather: Weather;
}

/** GDD §6.4: morning from 5 to 10, day from 6 to 20, evening from 16 to 23. */
export function isAbout(
  window: ActivityWindow,
  { minuteOfDay, weather }: Omit<Outdoors, 'season'>,
): boolean {
  const between = (from: number, to: number) => minuteOfDay >= from * 60 && minuteOfDay < to * 60;
  switch (window) {
    case 'always':
      return true;
    case 'day':
      return between(6, 20);
    case 'twilight':
      return between(5, 10) || between(16, 23);
    case 'rainOrEvening':
      return weather === 'rain' || between(16, 23);
  }
}

/** Share of a species among the prey of a zone. At zero it cannot be found there now. */
export function preyWeight(
  { id, habitats, window, rareInWinter, hidesFromSnow }: PreyDef,
  zone: ZoneId,
  outdoors: Outdoors,
  { mouseWeight, winterWeight }: Balance['spawns'],
): number {
  if (!habitats.includes(zone) || !isAbout(window, outdoors)) return 0;
  if (hidesFromSnow && outdoors.weather === 'snow') return 0;
  const isRare = rareInWinter && outdoors.season === 'leafbare';
  return (id === 'mouse' ? mouseWeight : 1) * (isRare ? winterWeight : 1);
}
