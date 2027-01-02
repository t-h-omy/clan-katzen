import type { Appearance } from '../../core/state.ts';
import type { SolidColor, Tones } from './palette.ts';
import { EYELID, EYES, FUR, INNER_EAR, NOSE, PUPIL, RIM, TORTOISESHELL } from './palette.ts';
import type { Direction, Pose, PoseShape } from './pose.ts';
import { poseShape } from './pose.ts';

/** Raise with every visible change. Part of all texture keys. */
export const RIG_REVISION = 3;
/** Width and height of every picture, also of a portrait. */
export const CELL = 64;
/** Ground point below the body, for depth sorting and collision. */
export const ANCHOR = { x: 32, y: 43 } as const;

export interface Raster {
  width: number;
  height: number;
  data: Uint8ClampedArray<ArrayBuffer>;
}

/** Forward, to the cat's own right, up. */
type Point = readonly [forward: number, right: number, up: number];
type PartName =
  | 'body'
  | 'chest'
  | 'head'
  | 'muzzle'
  | 'earRight'
  | 'earLeft'
  | 'frontLeg'
  | 'hindLeg'
  | 'frontPaw'
  | 'hindPaw'
  | 'tail';
/** Rounded cone between two points. `along` maps it onto its fur, for longer chains. */
interface Part {
  name: PartName;
  from: Point;
  to: Point;
  radii: readonly [number, number];
  along?: readonly [number, number];
}

const FORWARD: Readonly<Record<Direction, readonly [x: number, y: number]>> = {
  south: [0, 1],
  east: [1, 0],
  north: [0, -1],
  west: [-1, 0],
};
/** Camera height: ground depth is shortened to 0.6, height to 0.8. */
const [GROUND, HEIGHT] = [0.6, 0.8];
/** From the upper left front, normalized. */
const LIGHT = [-0.35, 0.3, 0.89] as const;

const BUILD = { slim: 0.85, standard: 1, stocky: 1.2 } as const;
const TAIL = {
  short: { segments: 3, length: 2.4, radius: 1.7 },
  standard: { segments: 5, length: 3, radius: 1.5 },
  bushy: { segments: 5, length: 3, radius: 2.6 },
} as const;

/** Parts of the full size. A kit has a big head on a small body. */
const YOUNG = { body: 0.62, head: 0.8, eyes: 1.3 } as const;
const HEAD_PARTS: readonly PartName[] = ['head', 'muzzle', 'earRight', 'earLeft'];

const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sized = (a: Point, by: number): Point => [a[0] * by, a[1] * by, a[2] * by];

function headPoint(shape: PoseShape): Point {
  const chest = 4.6 * shape.stretch;
  const [forward, side, up] = shape.head;
  return [chest + 4.6 + forward, side, 14.4 + shape.chest + up + shape.airborne];
}

function headParts(head: Point, look: Appearance, ears: PoseShape['ears'] = [0, 0]): Part[] {
  const fluff = look.furLength === 'long' ? 0.5 : 0;
  const parts: Part[] = [
    {
      // Wider than deep, for full cheeks.
      name: 'head',
      from: add(head, [-0.2, -1.2, 0]),
      to: add(head, [-0.2, 1.2, 0]),
      radii: [4.7 + fluff, 4.7 + fluff],
    },
    {
      name: 'muzzle',
      from: add(head, [2.6, 0, -1.6]),
      to: add(head, [4, 0, -1.8]),
      radii: [2.4, 1.7],
    },
  ];
  const pointed = look.ears === 'pointed';
  for (const [name, side, turn] of [
    ['earRight', 1, ears[0]],
    ['earLeft', -1, ears[1]],
  ] as const) {
    // An ear that turns away leans out and comes down a little.
    const [out, up] = pointed ? [4.8 + 1.7 * turn, 7.4 - 1.7 * turn] : [4.5 + turn, 5.3 - turn];
    parts.push({
      name,
      from: add(head, [-0.4, side * 3.4, 2.7]),
      to: add(head, [-0.7 - 0.8 * turn, side * out, up]),
      radii: pointed ? [2.1, 0.5] : [2.2, 1.7],
    });
  }
  return parts;
}

/** Everything in the cat's own axes, so all four directions share one anatomy. */
function buildCat(shape: PoseShape, look: Appearance): Part[] {
  const bulk = BUILD[look.body];
  const fluff = look.furLength === 'long' ? 0.8 : 0;
  const up = shape.airborne;
  const hip: Point = [-4.6 * shape.stretch, 0, 8.4 + shape.hip + up];
  const chest: Point = [4.6 * shape.stretch, 0, 8.8 + shape.chest + up];
  const head = headPoint(shape);
  const parts: Part[] = [
    { name: 'body', from: hip, to: chest, radii: [4.2 * bulk + fluff, 4.1 * bulk + fluff] },
    {
      name: 'chest',
      from: chest,
      to: add(head, [-1.4, 0, -1.4]),
      radii: [3.8 * bulk + fluff, 3.4],
    },
    ...headParts(head, look, shape.ears),
  ];
  shape.paws.forEach(([forward, lift], index) => {
    const isFront = index < 2;
    const side = (index % 2 === 0 ? 1 : -1) * 2.5 * bulk;
    const joint = isFront ? chest : hip;
    const paw: Point = [joint[0] + forward + (isFront ? 0.4 : -0.6), side, 1.5 + lift + up];
    parts.push(
      {
        name: isFront ? 'frontLeg' : 'hindLeg',
        from: [joint[0], side, Math.max(joint[2] - 1.6, 2)],
        to: paw,
        radii: [isFront ? 1.9 : 2.7, 1.4],
      },
      {
        name: isFront ? 'frontPaw' : 'hindPaw',
        from: paw,
        to: add(paw, [1.1, 0, -0.2]),
        radii: [1.5, 1.4],
      },
    );
  });

  const tail = TAIL[look.tail];
  let end = add(hip, [-3.4 * bulk, 0, 1]);
  for (let index = 0; index < tail.segments; index += 1) {
    const rise = shape.tail[0] * (1 + index * 0.45);
    const turn = shape.tail[1] * (index + 1);
    const flat = Math.cos(rise) * tail.length;
    const next: Point = [
      end[0] - Math.cos(turn) * flat,
      Math.sin(turn) * flat,
      Math.max(end[2] + Math.sin(rise) * tail.length, tail.radius),
    ];
    const width = (at: number) =>
      tail.radius * (look.tail === 'bushy' ? 0.65 + Math.sin(Math.PI * at * 0.85) * 0.5 : 1);
    const [start, stop] = [index / tail.segments, (index + 1) / tail.segments];
    const placed: Point = [next[0], end[1] + next[1], next[2]];
    parts.push({
      name: 'tail',
      from: end,
      to: placed,
      radii: [width(start) + fluff * 0.6, width(stop) + fluff * 0.6],
      along: [start, stop],
    });
    end = placed;
  }
  return parts;
}

/** The same cat as a kit. Its head sits where the small body carries it. */
function asKit(parts: readonly Part[], head: Point): Part[] {
  return parts.map((part) => {
    const isHead = HEAD_PARTS.includes(part.name);
    const by = isHead ? YOUNG.head : YOUNG.body;
    const place = (point: Point): Point =>
      isHead
        ? add(sized(head, YOUNG.body), sized(add(point, sized(head, -1)), by))
        : sized(point, by);
    return {
      ...part,
      from: place(part.from),
      to: place(part.to),
      radii: [part.radii[0] * by, part.radii[1] * by],
    };
  });
}

/** Stable value noise, 0 to 1. */
function hash(x: number, y: number, z: number): number {
  let value = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}
function noise(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  const [u, v, w] = [ease(x - i), ease(y - j), ease(z - k)];
  let sum = 0;
  for (let corner = 0; corner < 8; corner += 1) {
    const [a, b, c] = [corner & 1, (corner >> 1) & 1, corner >> 2];
    sum += hash(i + a, j + b, k + c) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w);
  }
  return sum;
}

/** Place on the fur. Moves with its part, so patterns never swim. */
interface FurSpot {
  part: Part;
  along: number;
  normal: Point;
}

const PART_SEED: Readonly<Record<PartName, number>> = {
  body: 0,
  chest: 20,
  head: 40,
  muzzle: 40,
  earRight: 60,
  earLeft: 80,
  frontLeg: 100,
  hindLeg: 120,
  frontPaw: 140,
  hindPaw: 160,
  tail: 180,
};
const LENGTH: Readonly<Partial<Record<PartName, number>>> = { body: 9, tail: 14, chest: 5 };
const isPaw = (name: PartName) => name === 'frontPaw' || name === 'hindPaw';

function furNoise({ part, along, normal }: FurSpot, size: number, seed: number): number {
  const offset = PART_SEED[part.name] + seed;
  // Left and right legs differ.
  const side = part.name.endsWith('Leg') ? Math.sign(part.from[1]) * 7 : 0;
  const forward = along * (LENGTH[part.name] ?? 4) + normal[0] * 4;
  return noise(forward / size + offset, (normal[1] * 4) / size + side, (normal[2] * 4) / size + 9);
}

function hasPattern(pattern: Appearance['pattern'], spot: FurSpot): boolean {
  const { part, along, normal } = spot;
  const [forward, right, up] = normal;
  switch (pattern) {
    case 'solid':
      return false;
    case 'tabby': {
      const stripe = (value: number) => value - Math.floor(value) < 0.42;
      if (part.name === 'body') return up > -0.45 && stripe(along * 3.6 + Math.abs(right) * 0.5);
      if (part.name === 'tail') return stripe(along * 4.2) || along > 0.88;
      if (part.name.endsWith('Leg')) return stripe(along * 2.4 + 0.3);
      if (part.name === 'head') {
        const forehead = up > 0.42 && Math.abs(Math.abs(right) - 0.36) < 0.15;
        const cheek = Math.abs(right) > 0.72 && stripe(up * 2.2 + 0.2);
        return forehead || cheek || (up > 0.4 && Math.abs(right) < 0.08);
      }
      return part.name === 'chest' && Math.abs(right) > 0.5 && stripe(along * 2);
    }
    case 'patched':
      if (part.name === 'earRight') return true;
      if (part.name === 'head') return right > 0.05 && up > -0.35;
      return !isPaw(part.name) && part.name !== 'muzzle' && furNoise(spot, 5, 3) > 0.53;
    case 'spotted':
      return !isPaw(part.name) && part.name !== 'muzzle' && furNoise(spot, 1.9, 11) > 0.62;
    case 'bicolor':
      if (isPaw(part.name) || part.name === 'muzzle') return true;
      if (part.name.endsWith('Leg')) return along > 0.35;
      if (part.name === 'head') return forward > 0.45 && Math.abs(right) < 0.34 - up * 0.25;
      if (part.name === 'chest') return forward > -0.1;
      return part.name === 'body' && up < -0.05;
  }
}

function hasWhite(marks: Appearance['whiteMarkings'], { part, along, normal }: FurSpot): boolean {
  const chest = marks === 'chest' || marks === 'chestAndPaws';
  if (chest && part.name === 'chest') return normal[0] > 0.1 && Math.abs(normal[1]) < 0.8;
  if (chest && part.name === 'body') return along > 0.8 && normal[0] > 0.3 && normal[2] < 0.3;
  const paws = marks === 'paws' || marks === 'chestAndPaws';
  if (paws && isPaw(part.name)) return true;
  if (paws && part.name.endsWith('Leg')) return along > 0.6;
  if (marks !== 'muzzle') return false;
  return (
    part.name === 'muzzle' ||
    (part.name === 'head' && normal[0] > 0.5 && normal[2] < 0.1 && Math.abs(normal[1]) < 0.6)
  );
}

/** The head lies across the cat, so its place from ear to ear includes `along`. */
function acrossHead(spot: FurSpot): FurSpot {
  const [forward, right, up] = spot.normal;
  const across = right * 0.8 + (spot.along * 2 - 1) * 0.2;
  return { ...spot, along: 0.5, normal: [forward, across, up] };
}

function furTones(look: Appearance, place: FurSpot): Tones {
  const spot = place.part.name === 'head' ? acrossHead(place) : place;
  let color: SolidColor;
  if (hasWhite(look.whiteMarkings, spot)) color = 'white';
  else if (hasPattern(look.pattern, spot)) color = look.patternColor;
  else if (look.baseColor === 'tortoiseshell') {
    color = TORTOISESHELL[furNoise(spot, 3, 31) > 0.5 ? 1 : 0];
  } else color = look.baseColor;
  return FUR[color];
}

interface View {
  direction: Direction;
  /** Raster position of `origin`. */
  x: number;
  y: number;
  origin: Point;
  scale: number;
}

interface Projection {
  x: number;
  y: number;
  /** Rises toward the camera. */
  near: number;
}

function project([forward, right, up]: Point, { direction, origin, ...view }: View): Projection {
  const [fx, fy] = FORWARD[direction];
  const [f, r, u] = [forward - origin[0], right - origin[1], up - origin[2]];
  const east = f * fx - r * fy;
  const south = f * fy + r * fx;
  return {
    x: view.x + east * view.scale,
    y: view.y + (south * GROUND - u * HEIGHT) * view.scale,
    near: (south * HEIGHT + u * GROUND) * view.scale,
  };
}

const NOBODY = -1;

/**
 * What can be seen in each pixel: how near it is, which part it belongs to and where on that
 * part it lies. All pictures have this size and are painted one after another, so they share it.
 */
const PIXELS = CELL * CELL;
const plot = {
  depth: new Float32Array(PIXELS),
  owner: new Int8Array(PIXELS),
  along: new Float64Array(PIXELS),
  normalX: new Float64Array(PIXELS),
  normalY: new Float64Array(PIXELS),
  fur: new Int32Array(PIXELS),
  edge: new Int32Array(PIXELS),
};

/** Keeps the nearest part for each pixel. Only what is seen in the end gets its fur afterward. */
function place(part: Part, index: number, view: View): void {
  const { scale } = view;
  const { depth, owner, along, normalX, normalY } = plot;
  const a = project(part.from, view);
  const b = project(part.to, view);
  const [ra, rb] = [part.radii[0] * scale, part.radii[1] * scale];
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const lengthSquared = dx * dx + dy * dy;
  // Seen end-on, a part has almost no length. The nearer of its ends and its middle then wins.
  const isShort = lengthSquared < 4 * scale * scale;
  const reach = Math.max(ra, rb) + 1;
  const top = Math.max(0, Math.floor(Math.min(a.y, b.y) - reach));
  const bottom = Math.min(CELL - 1, Math.ceil(Math.max(a.y, b.y) + reach));
  const left = Math.max(0, Math.floor(Math.min(a.x, b.x) - reach));
  const right = Math.min(CELL - 1, Math.ceil(Math.max(a.x, b.x) + reach));
  for (let y = top; y <= bottom; y += 1) {
    const py = y + 0.5;
    for (let x = left; x <= right; x += 1) {
      const px = x + 0.5;
      const at = y * CELL + x;
      for (let end = 0; end < (isShort ? 3 : 1); end += 1) {
        const t = isShort
          ? end / 2
          : Math.min(1, Math.max(0, ((px - a.x) * dx + (py - a.y) * dy) / lengthSquared));
        const radius = ra + (rb - ra) * t;
        const nx = (px - a.x - dx * t) / radius;
        const ny = (py - a.y - dy * t) / radius;
        const flat = nx * nx + ny * ny;
        if (flat > 1) continue;
        const near = a.near + (b.near - a.near) * t + Math.sqrt(1 - flat) * radius;
        if (near <= (depth[at] as number)) continue;
        depth[at] = near;
        owner[at] = index;
        along[at] = t;
        normalX[at] = nx;
        normalY[at] = ny;
      }
    }
  }
}

/** Gives the fur in one pixel its color and its darker edge. */
function dye(at: number, part: Part, look: Appearance, [fx, fy]: readonly [number, number]): void {
  const [nx, ny] = [plot.normalX[at] as number, plot.normalY[at] as number];
  const t = plot.along[at] as number;
  const flat = nx * nx + ny * ny;
  const nz = Math.sqrt(1 - flat);
  // Back from the screen into ground axes, then into the cat's own.
  const south = ny * GROUND + nz * HEIGHT;
  const up = -ny * HEIGHT + nz * GROUND;
  const normal: Point = [nx * fx + south * fy, -nx * fy + south * fx, up];
  const [start, stop] = part.along ?? [0, 1];
  const tones = furTones(look, { part, along: start + (stop - start) * t, normal });
  const light = nx * LIGHT[0] + south * LIGHT[1] + up * LIGHT[2];
  const isInner =
    (part.name === 'earRight' || part.name === 'earLeft') &&
    normal[0] > 0.35 &&
    t < 0.75 &&
    flat < 0.4;
  plot.fur[at] = isInner ? INNER_EAR : light > 0.72 ? tones[3] : light > 0.08 ? tones[2] : tones[1];
  plot.edge[at] = tones[0];
}

/**
 * Draws lines beside fur, and on fur right behind a much nearer part. Of several neighbors the
 * one below counts first, then those at the sides, then the one above.
 */
function outline(color: Int32Array, gap: number): void {
  const { fur, edge, depth } = plot;
  const sides = [CELL, 1, -1, -CELL] as const;
  for (let at = 0; at < PIXELS; at += 1) {
    const isFree = fur[at] === NOBODY;
    const own = depth[at] as number;
    const x = at % CELL;
    for (let side = 0; side < 4; side += 1) {
      const other = at + (sides[side] as number);
      if (other < 0 || other >= PIXELS || fur[other] === NOBODY) continue;
      // The next number may already lie in another row.
      if ((side === 1 && x === CELL - 1) || (side === 2 && x === 0)) continue;
      if (!isFree && (depth[other] as number) - own <= gap) continue;
      color[at] = edge[other] as number;
      break;
    }
  }
}

function draw(parts: Part[], look: Appearance, view: View, eyes: EyeStyle, rim: boolean): Raster {
  const forward = FORWARD[view.direction];
  plot.depth.fill(-Infinity);
  plot.owner.fill(NOBODY);
  plot.fur.fill(NOBODY);
  parts.forEach((part, index) => {
    place(part, index, view);
  });
  for (let at = 0; at < PIXELS; at += 1) {
    const owner = plot.owner[at] as number;
    if (owner !== NOBODY) dye(at, parts[owner] as Part, look, forward);
  }

  const color = plot.fur.slice();
  outline(color, 3.2 * view.scale);
  drawFace(look, view, eyes, (x, y, value) => {
    const index = y * CELL + x;
    const name = parts[plot.owner[index] ?? NOBODY]?.name;
    if (name === 'head' || name === 'muzzle') color[index] = value;
  });
  if (rim) addRim(color, CELL, CELL);

  const data = new Uint8ClampedArray(PIXELS * 4);
  for (let at = 0; at < PIXELS; at += 1) {
    const value = color[at] as number;
    if (value === NOBODY) continue;
    data[at * 4] = value >> 16;
    data[at * 4 + 1] = (value >> 8) & 255;
    data[at * 4 + 2] = value & 255;
    data[at * 4 + 3] = 255;
  }
  return { width: CELL, height: CELL, data };
}

interface EyeStyle {
  head: Point;
  closed: boolean;
  /** Size of the head and, apart from it, of the eyes. */
  size: number;
  eyes: number;
}

function drawFace(
  look: Appearance,
  view: View,
  { head, closed, size, eyes }: EyeStyle,
  paint: (x: number, y: number, color: number) => void,
): void {
  if (view.direction === 'north') return;
  const { scale } = view;
  const isSide = view.direction !== 'south';
  const onFace = (point: Point) => project(add(head, sized(point, size)), view);
  const fill = (center: Projection, w: number, h: number, value: number) => {
    const [columns, rows] = [
      Math.max(1, Math.round(w * scale)),
      Math.max(1, Math.round(h * scale)),
    ];
    const left = Math.round(center.x - columns / 2);
    const top = Math.round(center.y - rows / 2);
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        // Corners stay free on larger portraits.
        const u = ((column + 0.5) / columns) * 2 - 1;
        const v = ((row + 0.5) / rows) * 2 - 1;
        if (scale > 1.5 && u * u + v * v > 1.05) continue;
        paint(left + column, top + row, value);
      }
    }
  };
  for (const [side, tint] of [
    [1, EYES[look.rightEye]],
    [-1, EYES[look.leftEye]],
  ] as const) {
    // Seen from the side only the near eye shows. East shows the right one.
    if (isSide && side !== (view.direction === 'east' ? 1 : -1)) continue;
    const eye = onFace([isSide ? 2.7 : 4, side * (isSide ? 3 : 2.7), 0.4]);
    if (closed) {
      fill({ ...eye, y: eye.y + 0.5 * scale }, 2, scale > 1.5 ? 0.45 : 1, EYELID);
      continue;
    }
    if (scale > 1.5) fill(eye, 2.6 * eyes, 2.6 * eyes, EYELID);
    fill(eye, 2 * eyes, 2 * eyes, tint);
    const inward = view.direction === 'south' ? side : view.direction === 'east' ? 1 : -1;
    const shift = scale > 1.5 ? 0.15 : 0.5;
    const pupil = { ...eye, x: eye.x + inward * shift * scale };
    fill(pupil, (scale > 1.5 ? 0.7 : 1) * eyes, 1.8 * eyes, PUPIL);
  }
  fill(onFace([5.6, 0, -1.1]), scale > 1.5 ? 1.5 : 1.2, 0.9, NOSE);
}

function addRim(color: Int32Array, width: number, height: number): void {
  const solid = color.slice();
  for (let index = 0; index < solid.length; index += 1) {
    if (solid[index] !== NOBODY) continue;
    const x = index % width;
    const y = Math.floor(index / width);
    const touches =
      (x > 0 && solid[index - 1] !== NOBODY) ||
      (x < width - 1 && solid[index + 1] !== NOBODY) ||
      (y > 0 && solid[index - width] !== NOBODY) ||
      (y < height - 1 && solid[index + width] !== NOBODY);
    if (touches) color[index] = RIM;
  }
}

export interface CatFrame {
  pose: Pose;
  frame: number;
  direction: Direction;
  /** Accessibility outline. */
  rim?: boolean;
  young?: boolean;
}

export function renderCat(
  look: Appearance,
  { pose, frame, direction, rim, young }: CatFrame,
): Raster {
  const shape = poseShape(pose, frame);
  const view: View = {
    direction,
    ...ANCHOR,
    origin: [0, 0, 0],
    scale: 1,
  };
  const [head, parts] = [headPoint(shape), buildCat(shape, look)];
  const eyes = { head, closed: shape.eyesClosed, size: 1, eyes: 1 };
  if (!young) return draw(parts, look, view, eyes, rim ?? false);
  const small = { ...eyes, head: sized(head, YOUNG.body), size: YOUNG.head };
  return draw(asKit(parts, head), look, view, small, rim ?? false);
}

/** Head and chest of the same rig, seen from the front and enlarged. A kit has big eyes. */
export function renderPortrait(look: Appearance, isYoung = false): Raster {
  const shape = poseShape('sit', 0);
  const head = headPoint(shape);
  const names: PartName[] = ['head', 'muzzle', 'earLeft', 'earRight', 'chest', 'body'];
  const parts = buildCat(shape, look).filter(({ name }) => names.includes(name));
  const view: View = {
    direction: 'south',
    x: CELL / 2,
    y: 34,
    origin: head,
    scale: 4,
  };
  const eyes = { head, closed: false, size: 1, eyes: isYoung ? YOUNG.eyes : 1 };
  return draw(parts, look, view, eyes, false);
}

/** Identifies one finished frame in every texture cache. */
export function catKey(look: Appearance, { pose, frame, direction, rim, young }: CatFrame): string {
  const kind = [rim && 'rim', young && 'young'].filter(Boolean).join('+');
  return ['cat', RIG_REVISION, ...lookParts(look), direction, pose, frame, kind].join('/');
}
export const portraitKey = (look: Appearance) =>
  ['portrait', RIG_REVISION, ...lookParts(look)].join('/');

function lookParts(look: Appearance): string[] {
  const patternColor = look.pattern === 'solid' ? '-' : look.patternColor;
  return [
    look.baseColor,
    look.pattern,
    patternColor,
    look.leftEye,
    look.rightEye,
    look.furLength,
    look.body,
    look.ears,
    look.tail,
    look.whiteMarkings,
  ];
}
