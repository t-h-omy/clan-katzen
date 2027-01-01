import type { Pen } from './signs.ts';

/** What a brush needs: the pen that it replaces, and triangles. */
export interface Canvas extends Pen {
  fillTriangle: (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => unknown;
}

const MAX_CORNERS = 16;
/** Small circles need fewer corners to look round. */
const cornersOf = (radius: number) => Math.min(MAX_CORNERS, 6 + 2 * Math.ceil(radius));
/** Corners of a circle around zero with radius one, for every number of them. */
const ROUND = Array.from({ length: MAX_CORNERS + 1 }, (_, count) =>
  Array.from({ length: count + 1 }, (_corner, at) => {
    const angle = (at / count) * Math.PI * 2;
    return { x: Math.cos(angle), y: Math.sin(angle) };
  }),
);

/**
 * Draws round shapes as a fan of triangles. Phaser gives every circle a hundred corners and
 * searches them for triangles again in each picture, which took a fifth of the time for one.
 */
export function brushOn(canvas: Canvas): Pen {
  const fillRound = (x: number, y: number, width: number, height: number) => {
    const corners = ROUND[cornersOf(Math.max(width, height))] ?? [];
    for (let at = 1; at < corners.length; at += 1) {
      const [a, b] = [corners[at - 1], corners[at]];
      if (!a || !b) continue;
      canvas.fillTriangle(
        x,
        y,
        x + a.x * width,
        y + a.y * height,
        x + b.x * width,
        y + b.y * height,
      );
    }
  };
  return {
    fillStyle: (color, alpha) => canvas.fillStyle(color, alpha),
    lineStyle: (width, color, alpha) => canvas.lineStyle(width, color, alpha),
    fillCircle: (x, y, radius) => {
      fillRound(x, y, radius, radius);
    },
    fillEllipse: (x, y, width, height) => {
      fillRound(x, y, width / 2, height / 2);
    },
    fillPoints: (points, close) => canvas.fillPoints(points, close),
    strokeEllipse: (x, y, width, height) => canvas.strokeEllipse(x, y, width, height),
    lineBetween: (x, y, toX, toY) => canvas.lineBetween(x, y, toX, toY),
  };
}
