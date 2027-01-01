import type { GroundItem, Position } from '../core/state.ts';
import { isLegal } from '../world/recover.ts';
import type { World } from '../world/world.ts';
import { isInRange } from './interaction.ts';

/** No save holds more prey lying around in one zone. */
export const MAX_ON_GROUND = 64;
/** Where a piece lies, in tiles from the cat. The first free spot on open ground counts. */
const AROUND = [0, 0.6, -0.6].flatMap((y) => [0, 0.75, -0.75].map((x) => ({ x, y })));
/** Two pieces closer than this would hide each other. */
const APART = 0.5;

/** At this point, or beside what already lies there. */
export function freeSpot(
  world: World,
  radius: number,
  { zone, x, y }: Position,
  ground: readonly GroundItem[],
): Position {
  const spots = AROUND.map((step) => ({ zone, x: x + step.x, y: y + step.y }));
  // Under a bush or in a wall nobody would find it again.
  const isOpen = (spot: Position) => isLegal(world, spot, radius);
  const isFree = (spot: Position) => ground.every((thing) => !isInRange(spot, thing, APART));
  return spots.find((spot) => isFree(spot) && isOpen(spot)) ?? { zone, x, y };
}
