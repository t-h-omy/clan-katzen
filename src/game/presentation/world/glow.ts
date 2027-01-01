import type { Vec2 } from '../../core/state.ts';
import { TILE } from './ground.ts';
import { scatter } from './noise.ts';
import type { Outlook, Pen } from './signs.ts';
import { drawLeaf, LEAVES } from './signs.ts';

interface Clock {
  nowMs: number;
  motion: boolean;
}

const SUN = 0xffe3a0;
/** Each beam is drawn in so many slices that fade out toward the ground. */
const SLICES = 7;
/** Offsets in tiles from where the clan celebrates, and how wide each beam is. */
const BEAMS = [
  { x: -5.2, width: 1.3, late: 0 },
  { x: -2.9, width: 0.7, late: 1.7 },
  { x: -1, width: 1.7, late: 3.1 },
  { x: 1.6, width: 0.9, late: 4.4 },
  { x: 3.7, width: 1.4, late: 5.6 },
] as const;
/** Tiles that a beam leans to the side on its way down, and how long it is. */
const [LEAN, LENGTH] = [3.6, 10];
/** Sun that falls through the crowns onto the high rock. Draws light, so it needs to be added. */
export function drawBeams(
  pen: Pen,
  at: Vec2,
  { nowMs, motion, strength }: Clock & { strength: number },
): void {
  const top = at.y - LENGTH + 2.5;
  for (const { x, width, late } of BEAMS) {
    const breath = motion ? 0.75 + 0.25 * Math.sin(nowMs / 1900 + late) : 0.9;
    for (let slice = 0; slice < SLICES; slice += 1) {
      const [from, to] = [slice / SLICES, (slice + 1) / SLICES];
      const side = (share: number, edge: number) => ({
        x: (at.x + x + 2 - share * LEAN + edge * width * (1 + share * 0.5)) * TILE,
        y: (top + share * LENGTH) * TILE,
      });
      pen.fillStyle(SUN, 0.2 * strength * breath * (1 - from) ** 0.8);
      // Twice, so that the edges are softer than the middle.
      for (const edge of [0.5, 0.3]) {
        pen.fillPoints(
          [side(from, -edge), side(from, edge), side(to, edge), side(to, -edge)],
          true,
        );
      }
    }
  }
}

/** So many leaves are in the air at once, and each of them falls for so long. */
const [FALLING, FALL_MS] = [7, 7000];
/** Leaves that come down around the high rock. Without motion they would only hang there. */
export function drawFallingLeaves(pen: Pen, at: Vec2, { nowMs, motion }: Clock): void {
  if (!motion) return;
  for (let index = 0; index < FALLING; index += 1) {
    const time = nowMs / FALL_MS + index / FALLING;
    const [round, share] = [Math.floor(time), time % 1];
    const own = (salt: number) => scatter(round * FALLING + index, 5, salt);
    const sway = Math.sin(share * 9 + own(91) * 6);
    drawLeaf(
      pen,
      {
        x: (at.x - 7 + own(92) * 13 - share * 2 + sway * 0.4) * TILE,
        y: (at.y - 6 + share * 10) * TILE,
      },
      {
        angle: sway * 0.9 + own(93) * 3,
        size: 0.6 + own(94) * 0.25,
        color: LEAVES[index % LEAVES.length] ?? 0,
        alpha: Math.min(1, share * 6, (1 - share) * 6),
      },
    );
  }
}

/** One firefly lives in so many tiles. */
const MEADOW = 5;
const FIREFLY = 0xd8ff8a;
/** Radius and strength. Together they fade out softly. */
const HALO = [
  [9, 0.06],
  [6.5, 0.07],
  [4, 0.12],
  [1.5, 0.8],
] as const;
const wave = (value: number) => Math.sin(value * Math.PI * 2);
/** Little lights that wander about at night. They belong to the world, not to the screen. */
export function drawFireflies(
  pen: Pen,
  view: Outlook & { map: { width: number; height: number } },
  { nowMs, motion, strength }: Clock & { strength: number },
): void {
  const time = motion ? nowMs / 1000 : 0;
  const columns = [view.x - view.width / 2, view.x + view.width / 2].map((x) =>
    Math.floor(x / MEADOW),
  ) as [number, number];
  const rows = [view.y - view.height / 2, view.y + view.height / 2].map((y) =>
    Math.floor(y / MEADOW),
  ) as [number, number];
  for (let row = rows[0]; row <= rows[1]; row += 1) {
    for (let column = columns[0]; column <= columns[1]; column += 1) {
      const own = (salt: number) => scatter(column, row, salt);
      if (own(81) > 0.6) continue;
      const pace = 0.03 + own(82) * 0.03;
      const at = {
        x: (column + 0.5 + 0.42 * wave(time * pace + own(83))) * MEADOW,
        y: (row + 0.5 + 0.42 * wave(time * pace * 1.4 + own(84))) * MEADOW,
      };
      // Each one glows for a while and then rests.
      const glow = motion ? Math.max(0, wave(time * 0.16 + own(85))) : own(85);
      const alpha = strength * glow;
      const isOut = at.x < 0 || at.y < 0 || at.x > view.map.width || at.y > view.map.height;
      if (alpha < 0.05 || isOut) continue;
      const [x, y] = [at.x * TILE, at.y * TILE - 14];
      for (const [radius, share] of HALO) {
        pen.fillStyle(FIREFLY, alpha * share);
        pen.fillCircle(x, y, radius);
      }
    }
  }
}
