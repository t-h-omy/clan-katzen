import type { ZoneDef } from '../core/content.ts';
import type { ZoneId } from '../core/state.ts';

const zone = (
  id: ZoneId,
  width: number,
  height: number,
  preyCap: number,
  edges: ZoneId[],
): ZoneDef => ({ id, labelKey: `zone.${id}`, width, height, preyCap, edges });

export const zones: ZoneDef[] = [
  zone('camp', 48, 40, 0, ['sand', 'oak', 'creek']),
  zone('sand', 64, 48, 5, ['camp', 'wind', 'oak']),
  zone('oak', 96, 64, 12, ['camp', 'sand', 'wind', 'pine', 'creek', 'clearing']),
  zone('creek', 80, 64, 8, ['camp', 'oak', 'river', 'clearing']),
  zone('river', 80, 48, 5, ['creek']),
  zone('wind', 80, 48, 7, ['sand', 'oak']),
  zone('pine', 80, 64, 8, ['oak', 'shadow', 'clearing']),
  zone('shadow', 80, 48, 5, ['pine', 'clearing']),
  zone('clearing', 64, 48, 0, ['oak', 'creek', 'pine', 'shadow']),
];
