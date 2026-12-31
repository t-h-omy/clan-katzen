import { portionsOf } from '../game/core/ledger.ts';
import type { SceneThing } from '../game/core/stage.ts';
import type { PreyItem, Vec2 } from '../game/core/state.ts';

/** Offsets in tiles. The first ones make a small heap, the last ones widen it. */
const SPOTS: readonly Vec2[] = [
  { x: 0.05, y: 0.2 },
  { x: -0.4, y: 0 },
  { x: 0.45, y: 0 },
  { x: -0.6, y: 0.35 },
  { x: 0.7, y: 0.35 },
  { x: 0, y: -0.25 },
  { x: 0.05, y: 0.5 },
  { x: -0.95, y: 0.1 },
  { x: 1, y: 0.1 },
  { x: -0.55, y: -0.3 },
  { x: 0.55, y: -0.3 },
  { x: -1.2, y: 0.4 },
  { x: 1.3, y: 0.4 },
  { x: 0, y: -0.55 },
];
/** A full pile takes every spot. */
const PORTIONS_PER_SPOT = 3;

/** The fresh-kill pile as it lies in the world. The more portions, the bigger. */
export function heapOf(
  pile: readonly PreyItem[],
  at: Vec2,
  isOld: (item: PreyItem) => boolean,
): SceneThing[] {
  const count = Math.min(SPOTS.length, Math.ceil(portionsOf(pile) / PORTIONS_PER_SPOT));
  return SPOTS.slice(0, count).flatMap(({ x, y }, index) => {
    // Spread over the whole pile, so the heap shows what it is made of.
    const item = pile[Math.floor((index * pile.length) / count)];
    if (!item) return [];
    const pos = { x: at.x + x, y: at.y + y };
    return [{ id: `heap/${String(index)}`, kind: item.kind, pos, isOld: isOld(item) }];
  });
}
