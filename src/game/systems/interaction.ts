import type { Place } from '../core/content.ts';
import type { Id } from '../core/ids.ts';
import type { GameState, Position, Vec2 } from '../core/state.ts';

export interface Spot {
  id: Id;
  pos: Position;
}
/** In order of importance. */
export const TARGET_KINDS = ['quest', 'rescue', 'npc', 'supply', 'collectible', 'place'] as const;
export interface Target extends Spot {
  kind: (typeof TARGET_KINDS)[number];
}

const distanceTo = (from: Vec2, { pos }: Pick<Spot, 'pos'>) => {
  const [dx, dy] = [pos.x - from.x, pos.y - from.y];
  return Math.sqrt(dx * dx + dy * dy);
};

export const isInRange = (player: Position, target: Pick<Spot, 'pos'>, range: number): boolean =>
  target.pos.zone === player.zone && distanceTo(player, target) <= range;

/** The one closest to a point, however important the others are. */
export const nearestTo = <T extends Spot>(
  point: Position,
  targets: readonly T[],
  range: number,
): T | undefined =>
  targets
    .filter((target) => isInRange(point, target, range))
    .sort((a, b) => distanceTo(point, a) - distanceTo(point, b) || (a.id < b.id ? -1 : 1))[0];

/** The player stands within reach of this place. */
export const isNear = (
  { player }: Readonly<GameState>,
  { zone, x, y }: Place,
  range: number,
): boolean => isInRange(player.pos, { pos: { zone, x, y } }, range);

/** Everything in reach. The first one is offered, repeated requests go through the rest. */
export function targetsInRange<T extends Target>(
  player: Position,
  targets: readonly T[],
  range: number,
): T[] {
  return targets
    .filter((target) => isInRange(player, target, range))
    .sort(
      (a, b) =>
        TARGET_KINDS.indexOf(a.kind) - TARGET_KINDS.indexOf(b.kind) ||
        distanceTo(player, a) - distanceTo(player, b) ||
        (a.id < b.id ? -1 : 1),
    );
}
