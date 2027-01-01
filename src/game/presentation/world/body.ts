import type { SceneEffect } from '../../core/stage.ts';
import type { Vec2 } from '../../core/state.ts';
import { EFFECT_MS } from './signs.ts';

/** How far the picture of the own cat is from its place, in pixels, and how it is stretched. */
export interface Give {
  shift: Vec2;
  scale: Vec2;
}
/** How far the paws slip, and how much a catch presses the cat together. */
const [SLIP, PRESS] = [5, 0.14];

/** The body gives way for a moment after a jump. Where the cat really is never changes. */
export function giveOf(effects: readonly SceneEffect[], facing: Vec2, nowMs: number): Give {
  const give: Give = { shift: { x: 0, y: 0 }, scale: { x: 1, y: 1 } };
  for (const { kind, startMs } of effects) {
    const share = (nowMs - startMs) / EFFECT_MS[kind];
    if (share < 0 || share >= 1) continue;
    if (kind === 'missed') {
      const slip = Math.sin(share * Math.PI) * SLIP;
      give.shift = { x: facing.x * slip, y: facing.y * slip * 0.6 };
    }
    if (kind === 'caught') {
      // Down first, then up, and a little less every time.
      const press = Math.cos(share * Math.PI * 3) * (1 - share) * PRESS;
      give.scale = { x: 1 + press, y: 1 - press };
    }
  }
  return give;
}
