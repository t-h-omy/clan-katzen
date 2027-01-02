import { describe, expect, it } from 'vitest';
import type { Vec2 } from '../../src/game/core/state.ts';
import type { Canvas } from '../../src/game/presentation/world/brush.ts';
import { brushOn } from '../../src/game/presentation/world/brush.ts';
import type { Pen } from '../../src/game/presentation/world/signs.ts';

/** What arrives on the surface below the brush. */
function painted(draw: (pen: Pen) => void): { name: string; args: unknown[] }[] {
  const calls: { name: string; args: unknown[] }[] = [];
  const canvas = new Proxy({} as Canvas, {
    get:
      (_, name: string) =>
      (...args: unknown[]) =>
        calls.push({ name, args }),
  });
  draw(brushOn(canvas));
  return calls;
}
/** The triangles of a shape, each with its three corners. */
const trianglesOf = (draw: (pen: Pen) => void) =>
  painted(draw).flatMap(({ name, args }) => {
    if (name === 'fillStyle') return [];
    expect(name).toBe('fillTriangle');
    const [ax, ay, bx, by, cx, cy] = args as [number, number, number, number, number, number];
    const corners = [
      { x: ax, y: ay },
      { x: bx, y: by },
      { x: cx, y: cy },
    ] as const;
    return [corners];
  });
const areaOf = ([a, b, c]: readonly [Vec2, Vec2, Vec2]) =>
  Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2;
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

describe('brush', () => {
  it('leaves less than a third of a pixel between its edges and the circle', () => {
    for (const radius of [1, 2, 3, 4, 6, 9, 12]) {
      const gaps = trianglesOf((pen) => {
        pen.fillCircle(0, 0, radius);
      }).map(([, from, to]) => radius - Math.hypot((from.x + to.x) / 2, (from.y + to.y) / 2));
      expect(Math.max(...gaps), String(radius)).toBeLessThan(1 / 3);
    }
  });

  it.each([0.6, 1.5, 2.2, 3.6, 5, 9])(
    'fills a circle of radius %d with few triangles',
    (radius) => {
      const triangles = trianglesOf((pen) => {
        pen.fillCircle(40, 30, radius);
      });
      expect(triangles.length).toBeLessThanOrEqual(16);
      // Nobody sees the difference to a real circle.
      const share = sum(triangles.map(areaOf)) / (Math.PI * radius ** 2);
      expect(share).toBeGreaterThan(0.89);
      expect(share).toBeLessThan(1);
      for (const [middle, ...edge] of triangles) {
        expect(middle).toEqual({ x: 40, y: 30 });
        for (const { x, y } of edge) expect(Math.hypot(x - 40, y - 30)).toBeCloseTo(radius, 9);
      }
      // One begins where the last one ended, all the way around.
      triangles.forEach(([, from], at) => {
        const before = triangles.at(at - 1)?.[2];
        expect(before?.x).toBeCloseTo(from.x, 9);
        expect(before?.y).toBeCloseTo(from.y, 9);
      });
    },
  );

  it('fills an ellipse as wide and as high as asked for', () => {
    const corners = trianglesOf((pen) => {
      pen.fillEllipse(10, 20, 12, 8);
    }).flat();
    const spread = (axis: 'x' | 'y') => {
      const values = corners.map((corner) => corner[axis]);
      return [Math.min(...values), Math.max(...values)];
    };
    expect(spread('x')[0]).toBeCloseTo(4, 1);
    expect(spread('x')[1]).toBeCloseTo(16, 1);
    expect(spread('y')[0]).toBeCloseTo(16, 1);
    expect(spread('y')[1]).toBeCloseTo(24, 1);
  });

  it('fills every other shape from its first corner', () => {
    const chevron = [
      { x: 6, y: 0 },
      { x: -3, y: -5 },
      { x: -1, y: 0 },
      { x: -3, y: 5 },
    ];
    const triangles = trianglesOf((pen) => {
      pen.fillPoints(chevron, true);
    });
    expect(triangles).toHaveLength(2);
    // The corner in the middle stays free.
    expect(sum(triangles.map(areaOf))).toBeCloseTo(35, 9);
  });

  it('draws a line as broad as asked for, whatever its direction', () => {
    for (const angle of [0, 0.4, 1.5, 3, 4.6]) {
      const [x, y] = [5 + Math.cos(angle) * 20, 6 + Math.sin(angle) * 20];
      const triangles = trianglesOf((pen) => {
        pen.lineStyle(3, 0x17241e);
        pen.lineBetween(5, 6, x, y);
      });
      expect(triangles).toHaveLength(2);
      expect(sum(triangles.map(areaOf))).toBeCloseTo(60, 9);
      for (const corner of triangles.flat()) {
        // One and a half pixels beside one of its ends.
        const ends = [
          Math.hypot(corner.x - 5, corner.y - 6),
          Math.hypot(corner.x - x, corner.y - y),
        ];
        expect(Math.min(...ends)).toBeCloseTo(1.5, 9);
      }
    }
    const nothing = painted((pen) => {
      pen.lineBetween(3, 4, 3, 4);
    });
    expect(nothing).toEqual([]);
  });

  it('draws a line around an ellipse and leaves its middle free', () => {
    const triangles = trianglesOf((pen) => {
      pen.lineStyle(2, 0xffd56b, 0.5);
      pen.strokeEllipse(0, 0, 34, 18);
    });
    const ring = (wide: number, high: number) => Math.PI * wide * high;
    const area = ring(18, 10) - ring(16, 8);
    expect(sum(triangles.map(areaOf)) / area).toBeGreaterThan(0.97);
    expect(sum(triangles.map(areaOf)) / area).toBeLessThan(1.001);
    for (const { x, y } of triangles.flat()) {
      expect((x / 16) ** 2 + (y / 8) ** 2).toBeGreaterThan(0.999);
      expect((x / 18) ** 2 + (y / 10) ** 2).toBeLessThan(1.001);
    }
  });

  it('keeps the colors of lines and areas apart and sets each only when it is needed', () => {
    const calls = painted((pen) => {
      pen.fillStyle(0xffd56b, 0.5);
      pen.lineStyle(2, 0x17241e, 0.8);
      pen.fillCircle(0, 0, 2);
      pen.fillCircle(9, 0, 2);
      pen.lineBetween(5, 6, 7, 8);
      pen.fillCircle(0, 9, 2);
      pen.fillStyle(0x17241e);
      pen.fillCircle(9, 9, 2);
    });
    const isStyle = ({ name }: { name: string }) => name === 'fillStyle';
    expect(calls.filter(isStyle).map(({ args }) => args)).toEqual([
      [0xffd56b, 0.5],
      [0x17241e, 0.8],
      [0xffd56b, 0.5],
      [0x17241e, 1],
    ]);
  });
});
