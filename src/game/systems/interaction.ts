import type { Id } from '../core/ids.ts';
import type { Position, Vec2 } from '../core/state.ts';

/** In order of importance. */
export const TARGET_KINDS = ['quest', 'rescue', 'npc', 'supply', 'collectible', 'place'] as const;
export interface Target {
  id: Id;
  kind: (typeof TARGET_KINDS)[number];
  pos: Position;
}

const distanceTo = (from: Vec2, { pos }: Target) => {
  const [dx, dy] = [pos.x - from.x, pos.y - from.y];
  return Math.sqrt(dx * dx + dy * dy);
};

export const isInRange = (player: Position, target: Target, range: number): boolean =>
  target.pos.zone === player.zone && distanceTo(player, target) <= range;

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
