import type { Vec2 } from '../../core/state.ts';
import type { Pen } from './signs.ts';

/** What a brush needs below itself. */
export interface Canvas {
  fillStyle: (color: number, alpha?: number) => unknown;
  fillTriangle: (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => unknown;
}

const MAX_CORNERS = 16;
/** Small circles need fewer corners to look round. */
const cornersOf = (radius: number) => Math.min(MAX_CORNERS, 6 + 2 * Math.ceil(radius));
/** Corners of a circle around zero with radius one, for every number of them. */
const ROUND = Array.from({ length: MAX_CORNERS + 9 }, (_, count) =>
  Array.from({ length: count + 1 }, (_corner, at) => {
    const angle = (at / count) * Math.PI * 2;
    return { x: Math.cos(angle), y: Math.sin(angle) };
  }),
);
/** Corners of a line that runs around an ellipse. */
const RING = 24;

/**
 * Draws everything as triangles. Phaser gives every circle a hundred corners, searches each
 * shape for triangles again in every picture and builds a path for each line, which took a
 * fifth of the time for one picture.
 */
export function brushOn(canvas: Canvas): Pen {
  let fill = { color: 0, alpha: 1 };
  let line = { color: 0, alpha: 1, half: 1 };
  let used: { color: number; alpha: number } | undefined;
  const use = (style: { color: number; alpha: number }) => {
    if (used === style) return;
    used = style;
    canvas.fillStyle(style.color, style.alpha);
  };

  const fillRound = (x: number, y: number, width: number, height: number) => {
    use(fill);
    const corners = ROUND[cornersOf(Math.max(width, height))] as Vec2[];
    for (let at = 1; at < corners.length; at += 1) {
      const [a, b] = [corners[at - 1] as Vec2, corners[at] as Vec2];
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
    fillStyle: (color, alpha = 1) => {
      fill = { color, alpha };
    },
    lineStyle: (width, color, alpha = 1) => {
      line = { color, alpha, half: width / 2 };
    },
    fillCircle: (x, y, radius) => {
      fillRound(x, y, radius, radius);
    },
    fillEllipse: (x, y, width, height) => {
      fillRound(x, y, width / 2, height / 2);
    },
    /** Every corner has to be seen from the first one. */
    fillPoints: (points) => {
      use(fill);
      const from = points[0] as Vec2;
      for (let at = 2; at < points.length; at += 1) {
        const [a, b] = [points[at - 1] as Vec2, points[at] as Vec2];
        canvas.fillTriangle(from.x, from.y, a.x, a.y, b.x, b.y);
      }
    },
    strokeEllipse: (x, y, width, height) => {
      use(line);
      const corners = ROUND[RING] as Vec2[];
      const [near, far] = [-line.half, line.half];
      const point = (corner: Vec2, more: number): Vec2 => ({
        x: x + corner.x * (width / 2 + more),
        y: y + corner.y * (height / 2 + more),
      });
      for (let at = 1; at < corners.length; at += 1) {
        const [a, b] = [corners[at - 1] as Vec2, corners[at] as Vec2];
        const [inA, outA, inB, outB] = [
          point(a, near),
          point(a, far),
          point(b, near),
          point(b, far),
        ];
        canvas.fillTriangle(inA.x, inA.y, outA.x, outA.y, outB.x, outB.y);
        canvas.fillTriangle(inA.x, inA.y, outB.x, outB.y, inB.x, inB.y);
      }
    },
    lineBetween: (x, y, toX, toY) => {
      const long = Math.hypot(toX - x, toY - y);
      if (long === 0) return;
      use(line);
      const [aside, along] = [((y - toY) / long) * line.half, ((toX - x) / long) * line.half];
      canvas.fillTriangle(x + aside, y + along, x - aside, y - along, toX - aside, toY - along);
      canvas.fillTriangle(x + aside, y + along, toX - aside, toY - along, toX + aside, toY + along);
    },
  };
}
