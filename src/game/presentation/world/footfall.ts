import type { Footfall } from '../../core/sound.ts';
import type { Vec2 } from '../../core/state.ts';
import { TILE } from './ground.ts';
import { litBy } from './light.ts';
import { scatter } from './noise.ts';
import type { Pen } from './signs.ts';

/** Where a paw has touched the ground. */
export interface Print extends Footfall {
  pos: Vec2;
  /** Unit vector of the way. */
  facing: Vec2;
  startMs: number;
  /** Counts up, so that no two look alike. */
  index: number;
}
/** How long the ground shows it. Stone shows nothing. */
const LASTS_MS = { soil: 360, grass: 460, stone: 0, water: 520 } as const;
/** The shadow of the puff keeps it apart from bright sand. */
const DUST = { shadow: 0x7d6238, cloud: 0xfff3d2 } as const;
/** Parts of one puff, in its own size. */
const PUFF = [
  [-0.6, 0],
  [0.5, 0.1],
  [0, 0.45],
] as const;
const BLADES = [0x56773a, 0x9dbb64] as const;
const RIPPLE = 0xe6f6f5;

export const isOver = ({ material, startMs }: Print, nowMs: number) =>
  nowMs - startMs >= LASTS_MS[material];

/** One puff of dust, grass that bends, or a ring on the water. */
export function drawPrint(pen: Pen, print: Print, nowMs: number, light: number): void {
  const { material, tread, pos, facing, startMs, index } = print;
  const share = (nowMs - startMs) / LASTS_MS[material];
  if (!(share >= 0 && share < 1)) return;
  const own = (salt: number) => scatter(index, 7, salt);
  const side = index % 2 === 0 ? 1 : -1;
  // Beside the line that the cat walks on, as its paws are.
  const x = (pos.x - facing.x * 0.15 - facing.y * side * 0.14) * TILE;
  const y = (pos.y - facing.y * 0.15 + facing.x * side * 0.1) * TILE;
  if (material === 'water') {
    pen.lineStyle(1.5, litBy(RIPPLE, light), 0.8 * (1 - share));
    pen.strokeEllipse(x, y, 8 + share * 16, 4 + share * 8);
  } else if (material === 'grass') {
    // They rise again slowly.
    const bend = (tread === 'crouch' ? 0.7 : 1.1) * (1 - share ** 2);
    for (const blade of [-1, 0, 1]) {
      const lean = (facing.x * 0.6 + blade * 0.55 + (own(95) - 0.5) * 0.5) * bend;
      const foot = { x: x + blade * 3.5, y: y + 2 + Math.abs(blade) };
      const long = 7 + own(96 + blade) * 2;
      pen.lineStyle(1.6, litBy(BLADES[blade === 0 ? 1 : 0], light), Math.min(1, (1 - share) * 2));
      pen.lineBetween(
        foot.x,
        foot.y,
        foot.x + Math.sin(lean) * long,
        foot.y - Math.cos(lean) * long,
      );
    }
  } else if (material === 'soil' && tread !== 'crouch') {
    const size = (tread === 'sprint' ? 6 : 4.4) * (0.6 + share * 0.8);
    const at = { x: x - facing.x * (4 + share * 9), y: y - facing.y * (3 + share * 6) };
    for (const [tone, lift, alpha] of [
      [DUST.shadow, -1.5, 0.16],
      [DUST.cloud, share * 4, 0.42],
    ] as const) {
      pen.fillStyle(litBy(tone, light), alpha * (1 - share ** 2));
      for (const [along, up] of PUFF) {
        pen.fillCircle(at.x + along * size, at.y + 1 - lift - up * size, size * 0.6);
      }
    }
  }
}
