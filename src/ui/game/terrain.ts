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

/** Red, green and blue. */
const bytesOf = (color: string) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));

/** What lies in the graphics card is gone for good if that fails, and nobody would notice. */
export const IN_MEMORY: CanvasRenderingContext2DSettings = { willReadFrequently: true };

const pictures = new Map<string, HTMLCanvasElement>();

/** One pixel per tile. Painted once per zone. */
export function zonePicture({ id, width, height, map }: ZoneDef): HTMLCanvasElement {
  const known = pictures.get(id);
  if (known) return known;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', IN_MEMORY);
  const image = context?.createImageData(width, height);
  if (image) {
    map.ground.forEach((ground, tile) => {
      const detail = DETAILS[map.detail[tile] ?? 0] ?? 'none';
      const color = DETAIL_COLORS[detail] ?? GROUND_COLORS[GROUNDS[ground] ?? 'grass'];
      image.data.set([...bytesOf(color), 255], tile * 4);
    });
    context?.putImageData(image, 0, 0);
  }
  pictures.set(id, canvas);
  return canvas;
}
