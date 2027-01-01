import type { PortalDef, Side } from '../core/content.ts';
import type { Vec2 } from '../core/state.ts';
import type { Grid } from './grid.ts';

/** Points out of the zone. */
export const NORMALS: Record<Side, Vec2> = {
  north: { x: 0, y: -1 },
  east: { x: 1, y: 0 },
  south: { x: 0, y: 1 },
  west: { x: -1, y: 0 },
};
/** Rows along the edge that start the passage. */
export const TRIGGER_DEPTH = 1;

type Size = Pick<Grid, 'width' | 'height'>;

/** Point `depth` tiles inside the edge and `along` tiles along it. */
export function edgePoint(side: Side, { width, height }: Size, depth: number, along: number): Vec2 {
  switch (side) {
    case 'north':
      return { x: along, y: depth };
    case 'south':
      return { x: along, y: height - depth };
    case 'west':
      return { x: depth, y: along };
    case 'east':
      return { x: width - depth, y: along };
  }
}

/** Middle of the opening, where a route leaves the zone. */
export function exitOf({ side, offset, width }: PortalDef, size: Size): Vec2 {
  return edgePoint(side, size, TRIGGER_DEPTH / 2, offset + width / 2);
}
/** Arrival points: the player in front, two companions behind. All clear of the trigger. */
export function seatsOf({ side, offset, width }: PortalDef, size: Size): [Vec2, Vec2, Vec2] {
  const middle = offset + width / 2;
  return [
    edgePoint(side, size, 3.5, middle),
    edgePoint(side, size, 2.5, middle - 1),
    edgePoint(side, size, 2.5, middle + 1),
  ];
}

export function isInTrigger({ side, offset, width }: PortalDef, size: Size, pos: Vec2): boolean {
  const isVertical = side === 'west' || side === 'east';
  const along = isVertical ? pos.y : pos.x;
  const across = isVertical ? pos.x : pos.y;
  const length = isVertical ? size.width : size.height;
  const depth = side === 'west' || side === 'north' ? across : length - across;
  return depth <= TRIGGER_DEPTH && along >= offset && along <= offset + width;
}
/** How far one can go along a unit vector without ending up in the passage. */
export function shortOf(
  portal: PortalDef,
  size: Size,
  from: Vec2,
  direction: Vec2,
  length: number,
): number {
  const { x, y } = NORMALS[portal.side];
  const outward = direction.x * x + direction.y * y;
  const to = { x: from.x + direction.x * length, y: from.y + direction.y * length };
  if (outward <= 0 || isInTrigger(portal, size, from) || !isInTrigger(portal, size, to)) {
    return length;
  }
  const edge = edgePoint(portal.side, size, TRIGGER_DEPTH + 0.01, 0);
  const depth = (edge.x - from.x) * x + (edge.y - from.y) * y;
  return Math.max(0, depth / outward);
}
/** Entering the trigger counts only when moving out of the zone. */
export function isLeaving(portal: PortalDef, size: Size, from: Vec2, to: Vec2): boolean {
  const { x, y } = NORMALS[portal.side];
  return (
    !isInTrigger(portal, size, from) &&
    isInTrigger(portal, size, to) &&
    (to.x - from.x) * x + (to.y - from.y) * y > 0
  );
}
