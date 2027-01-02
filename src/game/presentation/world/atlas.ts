import Phaser from 'phaser';
import type { Vec2 } from '../../core/state.ts';
import { DIRECTIONS } from '../cat/pose.ts';
import type { Raster } from '../cat/render.ts';
import { BALL_FRAMES, paintBall } from './ball.ts';
import type { CritterPose } from './critters.ts';
import { CRITTER_FRAMES, CRITTER_KINDS, critterName, paintCritter } from './critters.ts';
import { paintProp, PROP_KINDS, VARIANTS } from './props.ts';
import type { ThingKind } from './things.ts';
import { paintThing, THING_KINDS } from './things.ts';

/** One picture with everything that stands, lies or runs about, apart from the cats. */
export const ATLAS = 'props';
const ATLAS_WIDTH = 1024;

export const thingName = (kind: ThingKind, isOld: boolean) => `thing/${kind}${isOld ? '/old' : ''}`;
export const propName = (kind: string, variant: number) => `${kind}/${variant}`;

interface Picture {
  name: string;
  raster: Raster;
  /** Where it touches its place. */
  anchor: Vec2;
}
const PAINTERS: readonly (() => Picture)[] = [
  ...PROP_KINDS.flatMap((kind) =>
    Array.from({ length: VARIANTS }, (_, variant) => () => ({
      name: propName(kind, variant),
      ...paintProp(kind, variant),
    })),
  ),
  ...THING_KINDS.flatMap((kind) =>
    [false, true].map((isOld) => () => ({
      name: thingName(kind, isOld),
      ...paintThing(kind, { isOld }),
    })),
  ),
  ...Array.from({ length: BALL_FRAMES }, (_, at) => () => ({
    name: `ball/${String(at)}`,
    ...paintBall(at),
  })),
  ...CRITTER_KINDS.flatMap((kind) =>
    (Object.keys(CRITTER_FRAMES) as CritterPose[]).flatMap((pose) =>
      DIRECTIONS.flatMap((direction) =>
        Array.from({ length: CRITTER_FRAMES[pose] }, (_, at) => () => ({
          name: critterName(kind, pose, direction, at),
          ...paintCritter(kind, pose, direction, at),
        })),
      ),
    ),
  ),
];

/**
 * Paints all of them, one with every step, so that it need not happen all at once. In the end it
 * tells where each of them touches its place.
 */
export function* buildAtlas(
  textures: Phaser.Textures.TextureManager,
): Generator<undefined, Map<string, Vec2>> {
  const anchors = new Map<string, Vec2>();
  const pictures: Picture[] = [];
  for (const paint of PAINTERS) {
    pictures.push(paint());
    yield;
  }
  pictures.sort((a, b) => b.raster.height - a.raster.height);
  let [x, y, row] = [0, 0, 0];
  const places = pictures.map(({ name, raster, anchor }) => {
    if (x + raster.width > ATLAS_WIDTH) [x, y, row] = [0, y + row + 1, 0];
    const place = { name, raster, x, y };
    anchors.set(name, anchor);
    x += raster.width + 1;
    row = Math.max(row, raster.height);
    return place;
  });
  const texture = textures.createCanvas(ATLAS, ATLAS_WIDTH, y + row);
  if (!texture) return anchors;
  for (const { name, raster, ...at } of places) {
    const image = new ImageData(raster.data, raster.width, raster.height);
    texture.context.putImageData(image, at.x, at.y);
    texture.add(name, 0, at.x, at.y, raster.width, raster.height);
  }
  texture.refresh();
  texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
  return anchors;
}
