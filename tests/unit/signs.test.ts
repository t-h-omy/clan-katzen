import { describe, expect, it } from 'vitest';
import type { SceneSmell } from '../../src/game/core/stage.ts';
import type { Vec2 } from '../../src/game/core/state.ts';
import type { Outlook, Pen } from '../../src/game/presentation/world/signs.ts';
import {
  drawAim,
  drawBadge,
  drawBond,
  drawCall,
  drawEffect,
  drawHeading,
  drawNotice,
  drawScent,
  drawTarget,
  drawWind,
  drawYou,
  EFFECT_MS,
} from '../../src/game/presentation/world/signs.ts';
import { TILE } from '../../src/game/presentation/world/ground.ts';
import { drawn, marks, only } from '../fixtures/pen.ts';

const player = { x: 20, y: 20 };
const calm = { nowMs: 0, motion: false };
const view: Outlook = { x: 4, y: 6, width: 40, height: 22.5 };
const trail = Array.from({ length: 8 }, (_, at) => ({ x: 10 + at, y: 20, age: 1 - at / 8 }));
const smell = (kind: SceneSmell['kind'], changes: Partial<SceneSmell> = {}): SceneSmell => ({
  id: kind,
  kind,
  direction: { x: 1, y: 0 },
  pos: undefined,
  trail: [],
  ...changes,
});

describe('signs in the world', () => {
  it('stand still for those who want no motion, and otherwise move', () => {
    const smells = [smell('prey', { trail, pos: { x: 18, y: 20 } }), smell('herb')];
    const signs: ((pen: Pen, clock: { nowMs: number; motion: boolean }) => void)[] = [
      (pen, clock) => {
        drawTarget(pen, player, clock);
      },
      (pen, clock) => {
        drawBadge(pen, player, 40, clock);
      },
      (pen, clock) => {
        drawScent(pen, player, smells, { ...clock, strength: 1 });
      },
      (pen, clock) => {
        drawWind(pen, { x: 1, y: 0 }, view, { ...clock, strength: 0 });
      },
      (pen, { nowMs, motion }) => {
        drawNotice(pen, player, 1, { sinceMs: nowMs, motion });
      },
      (pen, { nowMs, motion }) => {
        drawBond(pen, player, 40, { sinceMs: nowMs, motion });
      },
      (pen, clock) => {
        drawCall(pen, player, 40, { ...clock, lateMs: 0 });
      },
      (pen, clock) => {
        drawYou(pen, player, 58, clock);
      },
      (pen, clock) => {
        drawHeading(pen, player, { x: 0, y: -1 }, clock);
      },
    ];
    signs.forEach((sign, index) => {
      const at = (nowMs: number, motion: boolean) =>
        drawn((pen) => {
          sign(pen, { nowMs, motion });
        });
      expect(at(40, false), String(index)).toEqual(at(450, false));
      expect(at(40, true), String(index)).not.toEqual(at(450, true));
    });
  });

  it('keep to the budget of the art even on the largest screen', () => {
    const huge: Outlook = { x: 0, y: 0, width: 1920 / 27, height: 1080 / 27 };
    const wind = drawn((pen) => {
      drawWind(pen, { x: 0, y: 1 }, huge, { nowMs: 900, motion: true, strength: 1 });
    });
    const three = [1, 2, 3].map(() => smell('prey', { trail, pos: player }));
    const scents = drawn((pen) => {
      drawScent(pen, player, three, { nowMs: 900, motion: true, strength: 1 });
    });
    // Each streak has a rim and a color. Each dot as well.
    const streaks = only(wind, 'lineBetween').length / 2;
    expect(streaks).toBeGreaterThan(20);
    expect(streaks + only(scents, 'fillCircle').length / 2).toBeLessThanOrEqual(150);
  });
});

describe('help for somebody who has just begun', () => {
  const [x, y] = [player.x * TILE, player.y * TILE];
  const pointsOf = (strokes: ReturnType<typeof drawn>) =>
    only(strokes, 'fillPoints').map(({ args }) => args[0] as Vec2[]);

  it('is a board above the own cat that points down to it', () => {
    const strokes = drawn((pen) => {
      drawYou(pen, player, 58, calm);
    });
    for (const points of pointsOf(strokes)) {
      const low = points.reduce((most, point) => (point.y > most.y ? point : most));
      expect(low.x).toBe(x);
      expect(low.y).toBeLessThan(y - 30);
      expect(points.every((point) => Math.abs(point.x - x) < 20)).toBe(true);
    }
    // Dark letters on a bright board, both on it.
    const letters = only(strokes, 'lineBetween').flatMap(({ args }) => {
      const [fromX, fromY, toX, toY] = args as [number, number, number, number];
      return [
        { x: fromX, y: fromY },
        { x: toX, y: toY },
      ];
    });
    const sides = letters.map((point) => Math.sign(point.x - x));
    expect(new Set(sides)).toEqual(new Set([-1, 1]));
    const [, board = []] = pointsOf(strokes);
    const edge = Math.max(...board.map((point) => point.x));
    expect(Math.max(...letters.map((point) => point.x))).toBeLessThan(edge - 2);
    const tones = only(strokes, 'fillStyle').map(({ args }) => Number(args[0]) >> 16);
    expect(tones[1]).toBeGreaterThan(200);
    expect(Math.max(tones[0] ?? 255, tones[2] ?? 255)).toBeLessThan(60);
  });

  it('is an arrow on the ground that points to where the way goes on', () => {
    for (const heading of [
      { x: 1, y: 0 },
      { x: 0, y: -1 },
      { x: -Math.SQRT1_2, y: Math.SQRT1_2 },
    ]) {
      const heads = pointsOf(
        drawn((pen) => {
          drawHeading(pen, player, heading, calm);
        }),
      );
      expect(heads).toHaveLength(4);
      for (const points of heads) {
        const along = points.map((point) => (point.x - x) * heading.x + (point.y - y) * heading.y);
        const beside = points.map((point) => (point.x - x) * heading.y - (point.y - y) * heading.x);
        // In front of the cat, where nothing of it can cover the arrow.
        expect(Math.min(...along)).toBeGreaterThan(22);
        expect(Math.max(...along)).toBeLessThan(2.5 * TILE);
        // Its tip is the point farthest away, in the middle of it.
        const tip = along.indexOf(Math.max(...along));
        const middle = (Math.min(...beside) + Math.max(...beside)) / 2;
        expect(Math.abs((beside[tip] ?? 99) - middle)).toBeLessThan(1);
      }
    }
  });

  it('lets moss fly where the ball was pushed, in other colors than leaves', () => {
    const colorsOf = (kind: 'caught' | 'pushed') =>
      new Set(
        only(
          drawn((pen) => {
            drawEffect(
              pen,
              { id: 1, startMs: 0, kind, pos: player },
              { sinceMs: 60, motion: true },
            );
          }),
          'fillStyle',
        ).map(({ args }) => Number(args[0])),
      );
    const [leaves, moss] = [colorsOf('caught'), colorsOf('pushed')];
    expect(moss.size).toBeGreaterThan(2);
    // Only the rim is the same.
    expect([...moss].filter((color) => leaves.has(color)).length).toBeLessThanOrEqual(1);
  });
});

describe('the wind', () => {
  const streaks = (wind: Vec2, nowMs = 0) =>
    only(
      drawn((pen) => {
        drawWind(pen, wind, view, { nowMs, motion: true, strength: 0 });
      }),
      'lineBetween',
    ).map(({ args }) => args as [number, number, number, number]);

  it('points where it carries a scent', () => {
    for (const wind of [
      { x: 0, y: -1 },
      { x: 1, y: 0 },
      { x: -Math.SQRT1_2, y: Math.SQRT1_2 },
    ]) {
      for (const [x, y, toX, toY] of streaks(wind)) {
        const length = Math.hypot(toX - x, toY - y);
        expect((toX - x) / length).toBeCloseTo(wind.x, 5);
        expect((toY - y) / length).toBeCloseTo(wind.y, 5);
      }
    }
  });

  it('drifts that way and comes in again on the other side', () => {
    const [before, after] = [streaks({ x: 1, y: 0 }), streaks({ x: 1, y: 0 }, 200)];
    const shifts = after.map(([x], index) => (x - (before[index]?.[0] ?? 0)) / TILE);
    // Nearly all of them went on to the right, and those that had left began anew.
    expect(shifts.filter((shift) => shift > 0.3 && shift < 1).length).toBeGreaterThan(
      shifts.length * 0.8,
    );
    for (const [, , x, y] of after) {
      expect(Math.abs(x / TILE - view.x)).toBeLessThanOrEqual(view.width / 2 + 1);
      expect(Math.abs(y / TILE - view.y)).toBeLessThanOrEqual(view.height / 2 + 1);
    }
  });
});

describe('a scent', () => {
  const look = (smells: SceneSmell[]) =>
    drawn((pen) => {
      drawScent(pen, player, smells, { ...calm, strength: 1 });
    });

  it('has its own shape for prey and for herbs, not only its own color', () => {
    expect(only(look([smell('prey')]), 'fillCircle')).toHaveLength(2);
    expect(only(look([smell('herb')]), 'fillCircle')).toHaveLength(0);
    // A leaf and the tip of the arrow, each with its rim.
    expect(only(look([smell('herb')]), 'fillPoints')).toHaveLength(4);
  });

  it('shows the way of the animal and grows toward the freshest point', () => {
    const dots = only(look([smell('prey', { trail })]), 'fillCircle').filter(
      (_, at) => at % 2 === 1,
    );
    // The last one belongs to the arrow beside the cat.
    const [way, [arrow]] = [dots.slice(0, -1), dots.slice(-1)];
    expect(way.map(({ args: [x] }) => Number(x) / TILE)).toEqual(trail.map(({ x }) => x));
    const sizes = way.map(({ args: [, , radius] }) => Number(radius));
    expect([...sizes].sort((a, b) => a - b)).toEqual(sizes);
    expect(Number(arrow?.args[0])).toBeGreaterThan(player.x * TILE);
  });

  it('comes and goes softly, and its oldest points are the palest', () => {
    const strengths = (strength: number) =>
      only(
        drawn((pen) => {
          drawScent(pen, player, [smell('prey', { trail })], { ...calm, strength });
        }),
        'fillStyle',
      ).map(({ args: [, alpha] }) => Number(alpha));
    const full = strengths(1);
    // Each dot twice, for its rim and for itself. The arrow beside the cat comes last.
    const way = full.slice(0, 2 * trail.length);
    expect([...way].sort((a, b) => a - b)).toEqual(way);
    expect(way[0]).toBeLessThan(0.6);
    strengths(0.5).forEach((alpha, index) => {
      expect(alpha).toBeCloseTo((full[index] ?? 0) / 2, 9);
    });
    for (const alpha of strengths(0)) expect(alpha).toBe(0);
  });

  it('shows each of three sources, also when all lie in one direction', () => {
    const three = ['animal/1', 'animal/2', 'animal/3'].map((id) => smell('prey', { id }));
    const arrows = only(look(three), 'fillCircle')
      .filter((_, at) => at % 2 === 1)
      .map(({ args: [x] }) => Number(x));
    expect(arrows).toHaveLength(3);
    arrows.slice(1).forEach((x, index) => {
      expect(x - (arrows[index] ?? 0)).toBeGreaterThan(16);
    });
  });

  it('marks the place only of what is close', () => {
    const rings = (pos: Vec2 | undefined) =>
      only(look([smell('prey', { pos })]), 'strokeEllipse').length;
    expect(rings(undefined)).toBe(0);
    expect(rings({ x: 18, y: 20 })).toBe(1);
  });
});

describe('the hunt', () => {
  it('shows how far a jump goes, and what it would catch', () => {
    const strokes = drawn((pen) => {
      drawAim(pen, player, { direction: { x: 0, y: 1 }, length: 2.5, target: { x: 20, y: 22 } });
    });
    const points = only(strokes, 'lineBetween').flatMap(({ args }) => {
      const [x, y, toX, toY] = args as [number, number, number, number];
      return [
        [x, y],
        [toX, toY],
      ] as const;
    });
    for (const [x, y] of points) {
      expect(Math.hypot(x / TILE - player.x, y / TILE - player.y)).toBeCloseTo(2.5, 5);
    }
    const [ring] = only(strokes, 'strokeEllipse');
    expect(ring?.args.slice(0, 2)).toEqual([20 * TILE, 22 * TILE - 2]);
  });

  it('warns with one mark first and with two before the animal runs', () => {
    const notice = (stage: 1 | 2) =>
      drawn((pen) => {
        drawNotice(pen, player, stage, { sinceMs: 500, motion: true });
      });
    const bars = (stage: 1 | 2) => only(notice(stage), 'fillPoints').length / 2;
    expect(bars(1)).toBe(1);
    expect(bars(2)).toBe(2);
    // Two that stand apart on both sides, and not only twice the same in another color.
    const dots = (stage: 1 | 2) =>
      new Set(only(notice(stage), 'fillCircle').map(({ args: [x] }) => Number(x)));
    const middle = player.x * TILE;
    expect([...dots(1)]).toEqual([middle]);
    const [left = 0, right = 0] = [...dots(2)].sort((a, b) => a - b);
    expect(right - left).toBeGreaterThan(8);
    expect((left + right) / 2).toBeCloseTo(middle, 6);
    const colors = (stage: 1 | 2) =>
      new Set(only(notice(stage), 'fillStyle').map(({ args: [color] }) => color));
    // Only the rim is the same.
    expect([...colors(1)].filter((color) => colors(2).has(color))).toHaveLength(1);
    expect(colors(2).size).toBe(2);
  });

  it('tells a catch from a miss, for a short time and calmer without motion', () => {
    const effect = (kind: 'caught' | 'missed' | 'delivered', sinceMs: number, motion = true) =>
      marks(
        drawn((pen) => {
          drawEffect(pen, { id: 1, startMs: 0, kind, pos: player }, { sinceMs, motion });
        }),
      );
    for (const kind of ['caught', 'missed'] as const) {
      expect(effect(kind, 60).length, kind).toBeGreaterThan(effect(kind, 60, false).length);
      expect(effect(kind, 60, false).length, kind).toBeGreaterThan(0);
      expect(effect(kind, EFFECT_MS[kind]), kind).toEqual([]);
      expect(effect(kind, -1), kind).toEqual([]);
    }
    expect(effect('caught', 60)[0]?.name).toBe('fillPoints');
    expect(effect('missed', 60)[0]?.name).toBe('fillCircle');
    // What is delivered glides as the piece itself.
    expect(effect('delivered', 60)).toEqual([]);
  });
});

describe('the clan', () => {
  const callAt = (nowMs: number, lateMs = 0) =>
    marks(
      drawn((pen) => {
        drawCall(pen, player, 40, { nowMs, motion: true, lateMs });
      }),
    );

  it('calls, takes a breath and calls again, each cat in its own time', () => {
    const times = Array.from({ length: 36 }, (_, at) => at * 50);
    const isCalling = times.map((nowMs) => callAt(nowMs).length > 0);
    expect(isCalling.filter((is, at) => is && !isCalling[at - 1])).toHaveLength(2);
    expect(isCalling).toContain(false);
    expect(callAt(0)).not.toEqual(callAt(0, 200));
  });

  it('calls above its head, with strokes that point away from it', () => {
    const head = { x: player.x * TILE, y: player.y * TILE - 40 };
    const strokes = callAt(100);
    // Three of them, each with a rim.
    expect(strokes).toHaveLength(6);
    for (const { args } of strokes) {
      const [x = 0, y = 0, toX = 0, toY = 0] = args as number[];
      const [near, far] = [
        Math.hypot(x - head.x, y - head.y),
        Math.hypot(toX - head.x, toY - head.y),
      ];
      expect(far - near).toBeGreaterThan(4);
      expect(toY).toBeLessThan(head.y);
    }
  });

  it('shows a new friendship with a heart that ends by itself', () => {
    const heart = (sinceMs: number, motion = true) =>
      marks(
        drawn((pen) => {
          drawBond(pen, player, 40, { sinceMs, motion });
        }),
      );
    // With a rim, so that it stands out on every ground.
    expect(heart(300)).toHaveLength(2);
    expect(heart(EFFECT_MS.bond - 1)).toHaveLength(2);
    expect([heart(-1), heart(EFFECT_MS.bond)]).toEqual([[], []]);
    expect(heart(0, false)).toEqual(heart(900, false));
    expect(EFFECT_MS.bond).toBeGreaterThan(1000);
  });

  it('the heart stands upright above the head, warm and with a dark rim, and fades', () => {
    const head = player.y * TILE - 40;
    const at = (sinceMs: number) =>
      drawn((pen) => {
        drawBond(pen, player, 40, { sinceMs, motion: true });
      });
    const strokes = at(400);
    for (const { args } of only(strokes, 'fillPoints')) {
      const points = args[0] as Vec2[];
      const [low, high] = [
        Math.max(...points.map(({ y }) => y)),
        Math.min(...points.map(({ y }) => y)),
      ];
      // It rises from there.
      expect((low + high) / 2).toBeLessThan(head);
      // Two round halves above, one tip below.
      const wideAt = (y: number) => points.filter((point) => Math.abs(point.y - y) < 1.5).length;
      expect(wideAt(low)).toBe(1);
      expect(wideAt(high)).toBeGreaterThan(1);
    }
    const tones = only(strokes, 'fillStyle').map(({ args }) => Number(args[0]));
    const [rim = 0, heart = 0] = tones.map((tone) => tone >> 16);
    expect(rim).toBeLessThan(60);
    expect(heart).toBeGreaterThan(200);
    const alphas = [400, EFFECT_MS.bond * 0.85, EFFECT_MS.bond * 0.97].map((sinceMs) =>
      Number(only(at(sinceMs), 'fillStyle')[0]?.args[1]),
    );
    expect(alphas[0]).toBe(1);
    expect(alphas[1]).toBeLessThan(0.7);
    expect(alphas[2]).toBeLessThan(0.2);
  });
});
