import type { ZoneDef } from '../core/content.ts';
import type { ZoneId } from '../core/state.ts';
import type { ZoneContent } from './maps/author.ts';
import { camp } from './maps/camp.ts';
import { clearing } from './maps/clearing.ts';
import { creek } from './maps/creek.ts';
import { oak } from './maps/oak.ts';
import { pine } from './maps/pine.ts';
import { river } from './maps/river.ts';
import { sand } from './maps/sand.ts';
import { shadow } from './maps/shadow.ts';
import { wind } from './maps/wind.ts';

export const authored: ZoneContent[] = [
  camp,
  sand,
  oak,
  creek,
  river,
  wind,
  pine,
  shadow,
  clearing,
];

const zone = (
  { id, width, height, map, foreign }: ZoneContent,
  preyCap: number,
  navHash: string,
  edges: ZoneId[],
): ZoneDef => ({
  id,
  labelKey: `zone.${id}`,
  width,
  height,
  preyCap,
  edges,
  packId: `zone-${id}`,
  map,
  ...(foreign && { foreign }),
  navHash,
});

/** `npm run validate` prints the new hash after an intended change of a map. */
export const zones: ZoneDef[] = [
  zone(camp, 0, 'ad5d21e6', ['sand', 'oak', 'creek']),
  zone(sand, 5, 'd915af01', ['camp', 'wind', 'oak']),
  zone(oak, 12, '6a364184', ['camp', 'sand', 'wind', 'pine', 'creek', 'clearing']),
  zone(creek, 8, 'c8f6c754', ['camp', 'oak', 'river', 'clearing']),
  zone(river, 5, '562381d9', ['creek']),
  zone(wind, 7, '40c8b1b6', ['sand', 'oak']),
  zone(pine, 8, 'cf1c89ca', ['oak', 'shadow', 'clearing']),
  zone(shadow, 5, '1a8c5b5b', ['pine', 'clearing']),
  zone(clearing, 0, 'c6de6782', ['oak', 'creek', 'pine', 'shadow']),
];
