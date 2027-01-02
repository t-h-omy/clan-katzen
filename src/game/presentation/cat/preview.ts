import type { Appearance } from '../../core/state.ts';
import type { ThingKind } from '../world/things.ts';
import { paintThing as drawThing } from '../world/things.ts';
import type { Direction, Pose } from './pose.ts';
import { POSE_FRAMES } from './pose.ts';
import type { Raster } from './render.ts';
import { renderCat, renderPortrait } from './render.ts';

const FRAME_MS = 140;
/** What lies in the graphics card is gone for good if that fails, and nobody would notice. */
const IN_MEMORY: CanvasRenderingContext2DSettings = { willReadFrequently: true };

/** Native pixels. CSS enlarges them with `image-rendering: pixelated`. */
function paint(canvas: HTMLCanvasElement, { width, height, data }: Raster): void {
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', IN_MEMORY);
  context?.putImageData(new ImageData(data, width, height), 0, 0);
}

/** Uses the renderer of the world. Pass 0 as time for a still picture. */
export function paintPreview(
  canvas: HTMLCanvasElement,
  look: Appearance,
  view: { pose: Pose; direction: Direction; timeMs: number; rim?: boolean },
): void {
  const { timeMs, ...rest } = view;
  const frame = Math.floor(timeMs / FRAME_MS) % POSE_FRAMES[view.pose];
  paint(canvas, renderCat(look, { ...rest, frame }));
}

export function paintPortrait(canvas: HTMLCanvasElement, look: Appearance, isYoung = false): void {
  paint(canvas, renderPortrait(look, isYoung));
}

/** Bigger than in the world, where a mouse is only a few pixels long. */
export function paintThing(canvas: HTMLCanvasElement, kind: ThingKind, isOld: boolean): void {
  paint(canvas, drawThing(kind, { isOld, dot: 3 }).raster);
}
