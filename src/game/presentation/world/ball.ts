import { TILE } from './ground.ts';
import { hills } from './noise.ts';
import type { Prop, Shades } from './sketch.ts';
import { Sketch } from './sketch.ts';

/** Pictures for one turn of the ball. */
export const BALL_FRAMES = 8;
const [SIZE, RADIUS] = [24, 8.2];
/** Tiles that it rolls for one turn. */
const TURN = (Math.PI * 2 * RADIUS) / TILE;
const MOSS: Shades = [0x35501f, 0x55802c, 0x86b53e, 0xbfe070];
const TWIG = 0x7a5230;
/** Little flowers and a twig show that it turns: how far from the middle, and where on it. */
const FLOWERS = [
  [0.5, 0.3, 0xfff3c4],
  [0.62, 2.5, 0xffd56b],
  [0.45, 4.4, 0xfff3c4],
] as const;

export const ballName = (rolled: number): string => {
  const frame = Math.round((rolled / TURN) * BALL_FRAMES) % BALL_FRAMES;
  return `ball/${String((frame + BALL_FRAMES) % BALL_FRAMES)}`;
};

/** A ball of moss as wide as the head of a cat. The light stays where it is while it turns. */
export function paintBall(frame: number): Prop {
  const sketch = new Sketch(SIZE, SIZE);
  const [x, y] = [SIZE / 2 - 0.5, SIZE / 2 - 1];
  const angle = (frame / BALL_FRAMES) * Math.PI * 2;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  for (let row = 0; row < SIZE; row += 1) {
    for (let column = 0; column < SIZE; column += 1) {
      const [dx, dy] = [column - x, row - y];
      // Where this dot lies on the ball itself.
      const [u, v] = [dx * cos + dy * sin, dy * cos - dx * sin];
      const edge = RADIUS * (0.9 + hills(u + 40, v + 40, 2.2, 91) * 0.2);
      if (dx * dx + dy * dy > edge * edge) continue;
      const tuft = (hills(u + 40, v + 40, 2, 92) - 0.5) * 2.1;
      const light = 1.9 - (dx / RADIUS) * 0.7 - (dy / RADIUS) * 1.1 + tuft;
      sketch.dot(column, row, MOSS[Math.min(3, Math.max(0, Math.floor(light)))] ?? 0);
    }
  }
  const at = (far: number, turn: number) =>
    [x + Math.cos(angle + turn) * far * RADIUS, y + Math.sin(angle + turn) * far * RADIUS] as const;
  sketch.line(...at(0.15, 1.2), ...at(0.8, 1.5), TWIG);
  for (const [far, turn, color] of FLOWERS) {
    const [column, row] = at(far, turn);
    sketch.dot(column, row, color);
    sketch.dot(column + 1, row, color);
    sketch.dot(column, row + 1, color);
  }
  sketch.rim();
  const foot = Math.round(y + RADIUS);
  sketch.shadow(x + 1, foot + 1, RADIUS, 2);
  return { raster: sketch.raster(1), anchor: { x: SIZE / 2, y: foot } };
}
