import type { PreyKind } from '../../core/state.ts';
import type { Direction } from '../cat/pose.ts';
import type { Prop, Shades } from './sketch.ts';
import { Sketch } from './sketch.ts';

/** Living prey. More kinds join with the animals of the woods. */
export const CRITTER_KINDS = ['mouse'] as const satisfies readonly PreyKind[];
export type CritterKind = (typeof CRITTER_KINDS)[number];
/** Frames per pose. An attentive animal stands on its hind legs. */
export const CRITTER_FRAMES = { idle: 4, alert: 2, walk: 4, flee: 4 } as const;
export type CritterPose = keyof typeof CRITTER_FRAMES;
export const isCritter = (kind: PreyKind): kind is CritterKind =>
  CRITTER_KINDS.some((critter) => critter === kind);

/** Lighter than the lying piece, so that the living one shows up against grass and sand. */
const MOUSE: Shades = [0x4a3a30, 0x65503f, 0x86705b, 0xab927a];
const EAR = 0x4a3a30;
const [PINK, EYE, BELLY] = [0xdba79c, 0x120d0b, 0xc9b49c];
const [WIDTH, HEIGHT] = [28, 22];
/** Middle of the body and the row on which it stands. */
const [X, FOOT] = [13, 16];

interface Shape {
  /** Offsets of the front and the hind paws along the way, and how far they are lifted. */
  paws: readonly [front: number, hind: number, up: number];
  bob: number;
  /** The nose goes down to eat. */
  nod: number;
  /** End of the tail against its root. */
  tail: number;
}
function shapeOf(pose: CritterPose, frame: number): Shape {
  const beat = frame % CRITTER_FRAMES[pose];
  switch (pose) {
    case 'idle':
      return { paws: [0, 0, 0], bob: 0, nod: beat < 2 ? 1 : 0, tail: beat === 3 ? 1 : 2 };
    case 'alert':
      return { paws: [0, 0, 0], bob: beat, nod: 0, tail: 0 };
    case 'walk': {
      const swing = ([1, 0, -1, 0] as const)[beat as 0];
      return { paws: [swing, -swing, beat % 2], bob: beat % 2, nod: 0, tail: 2 - (beat % 2) };
    }
    case 'flee': {
      const reach = ([3, 1, -1, 1] as const)[beat as 0];
      return { paws: [reach, -reach, beat % 2], bob: beat % 2, nod: 0, tail: beat < 2 ? 3 : 4 };
    }
  }
}

type Paint = (sketch: Sketch, shape: Shape, pose: CritterPose) => void;

/** `side` is 1 to the right and −1 to the left. The light stays where it is. */
const profile =
  (side: 1 | -1): Paint =>
  (sketch, { paws: [front, hind, up], bob, nod, tail }, pose) => {
    const at = (forward: number) => X + side * forward;
    if (pose === 'alert') {
      sketch.line(at(-3), FOOT, at(-9), FOOT - 1, PINK);
      sketch.dot(at(-10), FOOT - 2, PINK);
      sketch.blob(at(-1), FOOT - 3.4, 3, 3.6, MOUSE, 3);
      sketch.blob(at(1), FOOT - 9, 2.5, 2.1, MOUSE, 5);
      sketch.box(at(0) - 1, FOOT - 13, 2, 3, EAR);
      sketch.dot(at(0) - (side < 0 ? 1 : 0), FOOT - 12, PINK);
      sketch.dot(at(2), FOOT - 9, EYE);
      sketch.dot(at(4), FOOT - 8 - bob, PINK);
      sketch.line(at(1), FOOT - 5, at(1), FOOT - 3, BELLY);
      sketch.dot(at(2), FOOT - 6 + bob, PINK);
      for (const paw of [-2, 1]) sketch.dot(at(paw), FOOT, PINK);
      return;
    }
    const isFast = pose === 'flee';
    const body = FOOT - 2.7 - bob;
    const long = isFast ? 5 : 4.3;
    // A gap of dark between body and tail lets the tail read as one.
    sketch.line(at(-long), body + 0.6, at(-long - 3), body + 1 - tail * 0.4, PINK);
    sketch.line(at(-long - 3), body + 1 - tail * 0.4, at(-long - 6), body + 1 - tail, PINK);
    sketch.blob(X, body, long, isFast ? 2.2 : 2.7, MOUSE, 3);
    const [head, height] = [long + 0.4, Math.round(body) + nod];
    sketch.blob(at(head), height, 2.3, 1.8, MOUSE, 5);
    if (isFast) sketch.box(at(head - 2) - (side > 0 ? 1 : 0), height - 3, 2, 1, EAR);
    else {
      sketch.box(at(head - 1.4) - 1, height - 4, 2, 2, EAR);
      sketch.dot(at(head - 1.4) - (side < 0 ? 1 : 0), height - 3, PINK);
    }
    sketch.dot(at(head + 0.6), height, EYE);
    sketch.dot(at(head + 2.6), height + 1, PINK);
    for (const [paw, lift] of [
      [2.4 + front, up],
      [-2.4 + hind, 0],
      [1.2 - front, 0],
      [-3.4 - hind, up],
    ] as const) {
      sketch.dot(at(paw), FOOT - lift, PINK);
    }
  };

/** Toward the viewer or away. The tail lies where it can be seen. */
const lengthwise =
  (isFront: boolean): Paint =>
  (sketch, { paws: [front, , up], bob, nod, tail }, pose) => {
    const isUp = pose === 'alert';
    const body = FOOT - 3 - bob;
    if (isFront) sketch.line(X + 3, FOOT - 1, X + 6, FOOT - 1 - tail, PINK);
    sketch.blob(X, isUp ? FOOT - 3.6 : body, 3.1, isUp ? 3.8 : 3, MOUSE, 3);
    // Whole rows, or the eyes would blur into the fur.
    const head = isUp ? FOOT - 9 : body - (isFront ? 1 : 2) + nod;
    const ears = head - nod - (isUp ? 4 : 3);
    for (const side of [-1, 1]) {
      sketch.box(X + side * 2.6 - 0.5, ears, 2, 2, EAR);
      if (isFront) sketch.dot(X + side * 2.6 - 0.5 + (side < 0 ? 1 : 0), ears + 1, PINK);
    }
    sketch.blob(X, head, 2.6, 2.1, MOUSE, 5);
    if (isFront) {
      sketch.dot(X - 1, head, EYE);
      sketch.dot(X + 1, head, EYE);
      sketch.dot(X, head + 1 + (isUp ? bob : 0), PINK);
      if (isUp) sketch.box(X - 1, FOOT - 5, 3, 3, BELLY);
    } else {
      sketch.line(X, FOOT - 1, X + 1, FOOT + 2, PINK);
      sketch.dot(X + (tail > 1 ? 2 : 1), FOOT + 3, PINK);
    }
    const step = front > 0 ? 1 : 0;
    sketch.dot(X - 2, FOOT - (step ? up : 0), PINK);
    sketch.dot(X + 2, FOOT - (step ? 0 : up), PINK);
  };

const VIEWS: Record<Direction, Paint> = {
  south: lengthwise(true),
  north: lengthwise(false),
  east: profile(1),
  west: profile(-1),
};

export const critterName = (
  kind: CritterKind,
  pose: CritterPose,
  direction: Direction,
  frame: number,
) => `prey/${kind}/${pose}/${direction}/${String(frame)}`;

/** One picture in the fine dots of the cats. The anchor lies between its paws. */
export function paintCritter(
  _kind: CritterKind,
  pose: CritterPose,
  direction: Direction,
  frame: number,
): Prop {
  const sketch = new Sketch(WIDTH, HEIGHT);
  VIEWS[direction](sketch, shapeOf(pose, frame), pose);
  sketch.rim();
  sketch.shadow(X, FOOT + 1, direction === 'east' || direction === 'west' ? 8 : 5, 1.8);
  return { raster: sketch.raster(1), anchor: { x: X, y: FOOT } };
}
