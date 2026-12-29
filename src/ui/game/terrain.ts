import type { ZoneDef } from '../../game/core/content.ts';
import type { Detail, Ground } from '../../game/core/terrain.ts';
import { DETAILS, GROUNDS } from '../../game/core/terrain.ts';

const GROUND_COLORS: Record<Ground, string> = {
  grass: '#6b9050',
  meadow: '#98b466',
  leaves: '#7b7745',
  needles: '#62664b',
  sand: '#d9c08a',
  path: '#b4976a',
  gravel: '#a39e92',
  mud: '#685948',
  den: '#836848',
  shallow: '#78b2bc',
  deep: '#2f6480',
};
const DETAIL_COLORS: Partial<Record<Detail, string>> = {
  tree: '#35542f',
  pine: '#2b4634',
  oak: '#3e5a2a',
  bush: '#4a6b37',
  gorse: '#a99a3c',
  bramble: '#46502f',
  thorns: '#46502f',
  rock: '#77766f',
  cliff: '#57554f',
  fence: '#6b4f33',
};

const pictures = new Map<string, HTMLCanvasElement>();

/** One pixel per tile. Painted once per zone. */
export function zonePicture({ id, width, height, map }: ZoneDef): HTMLCanvasElement {
  const known = pictures.get(id);
  if (known) return known;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  map.ground.forEach((ground, tile) => {
    const detail = DETAILS[map.detail[tile] ?? 0] ?? 'none';
    if (!context) return;
    context.fillStyle = DETAIL_COLORS[detail] ?? GROUND_COLORS[GROUNDS[ground] ?? 'grass'];
    context.fillRect(tile % width, Math.floor(tile / width), 1, 1);
  });
  pictures.set(id, canvas);
  return canvas;
}
