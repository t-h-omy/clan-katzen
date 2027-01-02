import type { SceneAim, SceneEffect, SceneFrame, SceneSmell } from '../../core/stage.ts';
import type { Vec2 } from '../../core/state.ts';
import { TILE } from './ground.ts';
import { scatter } from './noise.ts';

/** The part of a drawing surface that the signs need. Phaser's graphics have it. */
export interface Pen {
  fillStyle: (color: number, alpha?: number) => unknown;
  lineStyle: (width: number, color: number, alpha?: number) => unknown;
  fillCircle: (x: number, y: number, radius: number) => unknown;
  fillEllipse: (x: number, y: number, width: number, height: number) => unknown;
  fillPoints: (points: Vec2[], close?: boolean) => unknown;
  strokeEllipse: (x: number, y: number, width: number, height: number) => unknown;
  lineBetween: (x: number, y: number, toX: number, toY: number) => unknown;
}
/** The visible part of the world, in tiles. */
export interface Outlook extends Vec2 {
  width: number;
  height: number;
}
type Clock = Pick<SceneFrame, 'nowMs' | 'motion'>;

const [AMBER, INK, ALARM, WARMTH] = [0xffd56b, 0x17241e, 0xff8c52, 0xffa79a];
const AIR = 0xfaf6e4;
/** The rim keeps the cloud apart from the sand. */
const DUST = { rim: 0x6f5836, cloud: 0xf3e7c6 } as const;
/** Each kind of smell has its own shape as well. */
const SCENT = { prey: 0xffc766, herb: 0xbcea78 } as const;
export const LEAVES = [0x8fbf5a, 0xd9a441, 0xb5703a] as const;
/** Time between two calls of a cat. */
const CALL_MS = 900;
/** Moss flies off the ball. */
const MOSS = [0xa7d45a, 0x7fae3c, 0xd6ee9a] as const;
/** GDD §16.3: how long a catch, a miss, a delivery and a closer friendship can be seen. */
export const EFFECT_MS = {
  ...{ caught: 500, missed: 300, delivered: 350, bond: 1200 },
  pushed: 450,
} as const;

/** Twice: a dark rim first, then the color. */
function rimmed(color: number, grow: number, draw: (tone: number, more: number) => void): void {
  draw(INK, grow);
  draw(color, 0);
}
const turned = (points: readonly Vec2[], angle: number, size: number, { x, y }: Vec2): Vec2[] => {
  const [cos, sin] = [Math.cos(angle) * size, Math.sin(angle) * size];
  return points.map((point) => ({
    x: x + point.x * cos - point.y * sin,
    y: y + point.x * sin + point.y * cos,
  }));
};
const px = ({ x, y }: Vec2): Vec2 => ({ x: x * TILE, y: y * TILE });
const angleOf = ({ x, y }: Vec2) => Math.atan2(y, x);

/** Tip to the right. */
const LEAF: readonly Vec2[] = [
  { x: 7, y: 0 },
  { x: 3, y: -3 },
  { x: -1, y: -3.4 },
  { x: -5, y: -1.4 },
  { x: -7, y: 0 },
  { x: -5, y: 1.4 },
  { x: -1, y: 3.4 },
  { x: 3, y: 3 },
];
const HEART: readonly Vec2[] = [
  { x: 0, y: 7 },
  { x: -7, y: 0 },
  { x: -7.4, y: -3.6 },
  { x: -5, y: -6.2 },
  { x: -2.2, y: -6 },
  { x: 0, y: -3.4 },
  { x: 2.2, y: -6 },
  { x: 5, y: -6.2 },
  { x: 7.4, y: -3.6 },
  { x: 7, y: 0 },
];
const CHEVRON: readonly Vec2[] = [
  { x: 6, y: 0 },
  { x: -3, y: -5 },
  { x: -1, y: 0 },
  { x: -3, y: 5 },
];
/** Wide above and pointed below, like the bar of an exclamation mark. */
const WEDGE: readonly Vec2[] = [
  { x: -2.6, y: -12 },
  { x: 2.6, y: -12 },
  { x: 1.3, y: -3.8 },
  { x: -1.3, y: -3.8 },
];

/** Ring around what would answer to the interaction. */
export function drawTarget(pen: Pen, target: Vec2, { nowMs, motion }: Clock): void {
  const swell = motion ? Math.sin(nowMs / 260) * 1.5 : 0;
  const { x, y } = px(target);
  rimmed(AMBER, 3, (tone, more) => {
    pen.lineStyle(2 + more, tone, 1);
    pen.strokeEllipse(x, y, 34 + swell * 2, 18 + swell);
  });
}

/** A paw print where the way goes on. */
export function drawWaypoint(pen: Pen, waypoint: Vec2): void {
  const { x, y } = px(waypoint);
  rimmed(AMBER, 2, (tone, more) => {
    pen.fillStyle(tone, 1);
    pen.fillEllipse(x, y + 3, 10 + more, 8 + more);
    for (const [dx, dy] of [
      [-7, -3],
      [-2.5, -7],
      [2.5, -7],
      [7, -3],
    ] as const) {
      pen.fillCircle(x + dx, y + dy, 2.2 + more / 2);
    }
  });
}

/** Points down at the cat with whom the quest goes on. `height` lies between it and the paws. */
export function drawBadge(pen: Pen, pos: Vec2, height: number, { nowMs, motion }: Clock): void {
  const float = motion ? Math.sin(nowMs / 320) * 2 : 0;
  const x = pos.x * TILE;
  const y = pos.y * TILE - height + float;
  rimmed(AMBER, 3, (tone, more) => {
    pen.fillStyle(tone, 1);
    pen.fillPoints(
      [
        { x: x - 8 - more, y: y - 5 - more },
        { x: x + 8 + more, y: y - 5 - more },
        { x, y: y + 7 + more },
      ],
      true,
    );
    pen.fillCircle(x, y - 11, 3 + more);
  });
}

/** Both letters as lines that go on from point to point. */
const YOU: readonly (readonly Vec2[])[] = [
  [
    { x: -8.5, y: -5 },
    { x: -5, y: -5 },
    { x: -2, y: -2 },
    { x: -2, y: 2 },
    { x: -5, y: 5 },
    { x: -8.5, y: 5 },
    { x: -8.5, y: -5 },
  ],
  [
    { x: 2, y: -5 },
    { x: 2, y: 2 },
    { x: 4, y: 5 },
    { x: 6.5, y: 5 },
    { x: 8.5, y: 2 },
    { x: 8.5, y: -5 },
  ],
];
/** A board with „DU“ above the own cat, until the player has found it. */
export function drawYou(pen: Pen, pos: Vec2, height: number, { nowMs, motion }: Clock): void {
  const float = motion ? Math.abs(Math.sin(nowMs / 300)) * 4 : 0;
  const [x, y] = [pos.x * TILE, pos.y * TILE - height - float];
  rimmed(AMBER, 2.5, (tone, more) => {
    pen.fillStyle(tone, 1);
    const [wide, high] = [13.5 + more, 9 + more];
    pen.fillPoints(
      [
        { x: x - wide, y: y - high },
        { x: x + wide, y: y - high },
        { x: x + wide, y: y + high },
        { x: x + 5 + more, y: y + high },
        { x, y: y + 15 + more * 1.4 },
        { x: x - 5 - more, y: y + high },
        { x: x - wide, y: y + high },
      ],
      true,
    );
  });
  pen.fillStyle(INK, 1);
  pen.lineStyle(2.6, INK, 1);
  for (const letter of YOU) {
    letter.forEach((point, index) => {
      const before = letter[index - 1];
      pen.fillCircle(x + point.x, y + point.y, 1.3);
      if (before) pen.lineBetween(x + before.x, y + before.y, x + point.x, y + point.y);
    });
  }
}

/** Two arrowheads on the ground beside the cat, one after the other, where the way goes on. */
export function drawHeading(pen: Pen, player: Vec2, heading: Vec2, { nowMs, motion }: Clock): void {
  const angle = angleOf(heading);
  const middle = { x: player.x * TILE, y: player.y * TILE - 4 };
  const swell = motion ? (Math.sin(nowMs / 220) + 1) * 2.5 : 2;
  for (const [step, size] of [
    [0, 1.25],
    [1, 1.6],
  ] as const) {
    const far = 38 + step * 15 + swell;
    const at = { x: middle.x + Math.cos(angle) * far, y: middle.y + Math.sin(angle) * far * 0.9 };
    rimmed(AMBER, 0.55, (tone, more) => {
      pen.fillStyle(tone, 1);
      pen.fillPoints(turned(CHEVRON, angle, size + more, at), true);
    });
  }
}

/** How far the cat gets and what it would catch. Lies on the ground. */
export function drawAim(pen: Pen, player: Vec2, { direction, length, target }: SceneAim): void {
  const angle = angleOf(direction);
  const from = px(player);
  const at = (distance: number, turn = 0): Vec2 => ({
    x: from.x + Math.cos(angle + turn) * distance * TILE,
    y: from.y + Math.sin(angle + turn) * distance * TILE,
  });
  const arc = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((step) => at(length, step * 0.11));
  const prey = px(target);
  rimmed(AMBER, 2.5, (tone, more) => {
    pen.lineStyle(1.8 + more, tone, 0.95);
    arc.slice(1).forEach((point, index) => {
      const before = arc[index];
      if (before) pen.lineBetween(before.x, before.y, point.x, point.y);
    });
    pen.strokeEllipse(prey.x, prey.y - 2, 24, 14);
    pen.fillStyle(tone, 0.95);
    for (let distance = 0.75; distance < length - 0.25; distance += 0.35) {
      const { x, y } = at(distance);
      pen.fillCircle(x, y, 1.4 + more / 2);
    }
  });
}

/** First stage: it has noticed something. Second stage: it is off, two marks leaning apart. */
export function drawNotice(
  pen: Pen,
  pos: Vec2,
  stage: 1 | 2,
  { sinceMs, motion }: { sinceMs: number; motion: boolean },
): void {
  const pop = motion ? 1 + 0.6 * Math.max(0, 1 - sinceMs / 140) : 1;
  const size = (stage === 1 ? 1 : 1.25) * pop;
  const { x, y } = px(pos);
  for (const side of stage === 1 ? [0] : [-1, 1]) {
    const foot = { x: x + side * 4.2 * size, y: y - 20 };
    rimmed(stage === 1 ? AMBER : ALARM, 2, (tone, more) => {
      pen.fillStyle(tone, 1);
      const bar = WEDGE.map((point) => ({
        x: point.x + Math.sign(point.x) * more,
        y: point.y + (point.y < -8 ? -more : more),
      }));
      pen.fillPoints(turned(bar, side * 0.2, size, foot), true);
      pen.fillCircle(foot.x, foot.y, 1.8 * size + more);
    });
  }
}

/** Rises from a cat whose friendship has become closer. */
export function drawBond(
  pen: Pen,
  pos: Vec2,
  height: number,
  { sinceMs, motion }: { sinceMs: number; motion: boolean },
): void {
  const share = sinceMs / EFFECT_MS.bond;
  if (share < 0 || share >= 1) return;
  const size = motion ? Math.min(1, share * 6) : 1;
  const at = { x: pos.x * TILE, y: pos.y * TILE - height - (motion ? share * 12 : 6) };
  const alpha = Math.min(1, (1 - share) * 4);
  for (const [tone, grow] of [
    [INK, 1.4],
    [WARMTH, 1],
  ] as const) {
    pen.fillStyle(tone, alpha);
    pen.fillPoints(turned(HEART, 0, size * grow, at), true);
  }
}

/** Short strokes above the head of a cat that calls out. */
export function drawCall(
  pen: Pen,
  pos: Vec2,
  height: number,
  { nowMs, motion, lateMs }: Clock & { lateMs: number },
): void {
  const share = motion ? ((nowMs + lateMs) / CALL_MS) % 1 : 0.3;
  // Each call is followed by a breath.
  if (share > 0.6) return;
  const [x, y] = [pos.x * TILE, pos.y * TILE - height];
  const near = 5 + share * 7;
  rimmed(AMBER, 2, (tone, more) => {
    pen.lineStyle(2 + more, tone, Math.min(1, (0.6 - share) * 5));
    for (const turn of [-0.9, 0, 0.9]) {
      const [dx, dy] = [Math.sin(turn), -Math.cos(turn)];
      pen.lineBetween(x + dx * near, y + dy * near, x + dx * (near + 6), y + dy * (near + 6));
    }
  });
}

export function drawLeaf(
  pen: Pen,
  at: Vec2,
  { angle, size, color, alpha }: { angle: number; size: number; color: number; alpha: number },
): void {
  pen.fillStyle(INK, alpha);
  pen.fillPoints(turned(LEAF, angle, size * 1.4, at), true);
  pen.fillStyle(color, alpha);
  pen.fillPoints(turned(LEAF, angle, size, at), true);
}
/** Dots for prey, leaves for herbs. */
function drawSmell(pen: Pen, kind: SceneSmell['kind'], at: Vec2, size: number, alpha: number) {
  if (kind === 'herb') {
    drawLeaf(pen, at, { angle: -1.1, size, color: SCENT.herb, alpha });
    return;
  }
  pen.fillStyle(INK, alpha);
  pen.fillCircle(at.x, at.y, 3.6 * size + 1.6);
  pen.fillStyle(SCENT.prey, alpha);
  pen.fillCircle(at.x, at.y, 3.6 * size);
}

/**
 * Trails along the way that the animals have really taken, freshest points biggest, and
 * around the player the direction of every source. Only what is close shows its place.
 */
export function drawScent(
  pen: Pen,
  player: Vec2,
  smells: readonly SceneSmell[],
  { nowMs, motion, strength }: Clock & { strength: number },
): void {
  for (const { kind, trail, pos } of smells) {
    const wave = motion ? (nowMs / 1100) % 1 : 1;
    trail.forEach(({ x, y, age }, index) => {
      // The light runs toward the freshest point.
      const share = trail.length > 1 ? index / (trail.length - 1) : 1;
      const glow = motion ? Math.max(0, 1 - Math.abs(share - wave) * 4) : 0;
      const alpha = strength * (0.95 - age * 0.45);
      drawSmell(pen, kind, px({ x, y }), 0.75 + (1 - age) * 0.35 + glow * 0.35, alpha);
    });
    if (!pos) continue;
    const { x, y } = px(pos);
    const swell = motion ? (nowMs / 900) % 1 : 0.4;
    pen.lineStyle(2, SCENT[kind], strength * (1 - swell * 0.8));
    pen.strokeEllipse(x, y - 3, 22 + swell * 18, 13 + swell * 11);
    if (trail.length === 0) drawSmell(pen, kind, { x, y: y - 22 }, 1, strength);
  }
  // The body of the cat is higher than its paws.
  const middle = { x: player.x * TILE, y: player.y * TILE - 12 };
  smells.forEach(({ kind, direction }, index) => {
    const angle = angleOf(direction);
    const along = (distance: number) => ({
      x: middle.x + Math.cos(angle) * distance,
      y: middle.y + Math.sin(angle) * distance,
    });
    // One farther out than the other, so that two in one direction can both be seen.
    const distance = 42 + index * 24;
    drawSmell(pen, kind, along(distance), 1.15, strength);
    rimmed(SCENT[kind], 0.5, (tone, more) => {
      pen.fillStyle(tone, strength);
      pen.fillPoints(turned(CHEVRON, angle, 0.8 + more, along(distance + 12)), true);
    });
  });
}

const wrapped = (value: number, size: number) => ((value % size) + size) % size;
/** Tiles per second. */
const DRIFT = 2.6;
/** One streak on so many tiles, and closer together for a cat that follows its nose. */
const SPACE = { calm: 22, keen: 12 };
const MAX_STREAKS = 48;
/** Streaks in the air that go where it carries a scent. Without motion they only point there. */
export function drawWind(
  pen: Pen,
  wind: Vec2,
  view: Outlook,
  { nowMs, motion, strength }: Clock & { strength: number },
): void {
  const [width, height] = [view.width + 2, view.height + 2];
  const space = SPACE.calm + (SPACE.keen - SPACE.calm) * strength;
  const count = Math.min(MAX_STREAKS, Math.round((width * height) / space / (motion ? 1 : 2)));
  const passed = motion ? (nowMs / 1000) * DRIFT : 0;
  const side = { x: -wind.y, y: wind.x };
  for (let index = 0; index < count; index += 1) {
    const pace = 0.8 + scatter(index, 3, 71) * 0.5;
    const sway = motion ? Math.sin(nowMs / 700 + index * 2.4) * 0.18 : 0;
    // They belong to the world and come in again on the other side of the picture.
    const at = (axis: 'x' | 'y', size: number, salt: number) =>
      view[axis] -
      size / 2 +
      wrapped(
        scatter(index, 1, salt) * size +
          wind[axis] * passed * pace +
          side[axis] * sway -
          view[axis] +
          size / 2,
        size,
      );
    const head = px({ x: at('x', width, 72), y: at('y', height, 73) });
    const long = 13 + scatter(index, 2, 74) * 10;
    const alpha = 0.4 + strength * 0.4;
    for (const [tone, line, more] of [
      [INK, 3.6, 0.45],
      [AIR, 1.6, 1],
    ] as const) {
      pen.lineStyle(line, tone, alpha * more);
      pen.lineBetween(head.x - wind.x * long, head.y - wind.y * long, head.x, head.y);
      pen.fillStyle(tone, alpha * more);
      pen.fillPoints(turned(CHEVRON, angleOf(wind), 0.42 + (line - 1.6) * 0.12, head), true);
    }
  }
}

/** Leaves whirl up around a catch, sand where the paws have found nothing. */
export function drawEffect(
  pen: Pen,
  { kind, pos }: SceneEffect,
  { sinceMs, motion }: { sinceMs: number; motion: boolean },
): void {
  const share = sinceMs / EFFECT_MS[kind];
  if (kind === 'delivered' || kind === 'bond' || share < 0 || share >= 1) return;
  const colors = kind === 'pushed' ? MOSS : LEAVES;
  const { x, y } = px(pos);
  if (kind === 'missed') {
    const spread = motion ? share : 0.5;
    const puffs = [
      [-9, 1, 3],
      [-4, 3, 4],
      [3, 3, 3.4],
      [8, 0, 4],
      [0, -3, 2.6],
    ].slice(0, motion ? 5 : 3) as [number, number, number][];
    for (const part of ['rim', 'cloud'] as const) {
      pen.fillStyle(DUST[part], 0.8 * (1 - share));
      for (const [dx, dy, size] of puffs) {
        const radius = size * (0.8 + spread) + (part === 'rim' ? 1.2 : 0);
        pen.fillCircle(x + dx * (1 + spread), y + dy - spread * 4, radius);
      }
    }
    return;
  }
  const count = motion ? 7 : 4;
  const out = motion ? 1 - (1 - share) ** 2 : 0.55;
  const alpha = Math.min(1, (1 - share) * 2.5);
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2 + 0.4;
    const far = 7 + out * (18 + scatter(index, 4, 75) * 10);
    drawLeaf(
      pen,
      {
        x: x + Math.cos(angle) * far,
        y: y - 8 + Math.sin(angle) * far * 0.7 - Math.sin(out * Math.PI) * 9,
      },
      {
        angle: angle + (motion ? share * 3 : 0),
        size: 0.75,
        color: colors[index % colors.length] ?? AMBER,
        alpha,
      },
    );
  }
}
