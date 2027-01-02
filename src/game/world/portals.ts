import type { PortalDef, Side } from '../core/content.ts';
import type { Vec2 } from '../core/state.ts';
import type { Grid } from './grid.ts';
import { isSolid } from './grid.ts';

/** Points out of the zone. */
export const NORMALS: Record<Side, Vec2> = {
  north: { x: 0, y: -1 },
  east: { x: 1, y: 0 },
  south: { x: 0, y: 1 },
  west: { x: -1, y: 0 },
};
/** Rows along the edge that start the passage. */
export const TRIGGER_DEPTH = 1;
/** The trail to a passage may clear so many more tiles of the edge. They belong to it as well. */
const BESIDE = 2;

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

/** Whether a cat stands in the opening. All of it counts that has no wall in between. */
export function isInTrigger({ side, offset, width }: PortalDef, grid: Grid, pos: Vec2): boolean {
  const isVertical = side === 'west' || side === 'east';
  const along = isVertical ? pos.y : pos.x;
  const across = isVertical ? pos.x : pos.y;
  const length = isVertical ? grid.width : grid.height;
  const depth = side === 'west' || side === 'north' ? across : length - across;
  if (depth > TRIGGER_DEPTH) return false;
  if (along >= offset && along <= offset + width) return true;
  const [first, way] = along < offset ? [offset - 1, -1] : [offset + width, 1];
  for (let beside = 0; beside < BESIDE; beside += 1) {
    const at = first + beside * way;
    const tile = edgePoint(side, grid, 0.5, at + 0.5);
    if (isSolid(grid, Math.floor(tile.x), Math.floor(tile.y))) return false;
    if (Math.floor(along) === at) return true;
  }
  return false;
}
/** How far one can go along a unit vector without ending up in the passage. */
export function shortOf(
  portal: PortalDef,
  grid: Grid,
  from: Vec2,
  direction: Vec2,
  length: number,
): number {
  const { x, y } = NORMALS[portal.side];
  const outward = direction.x * x + direction.y * y;
  const to = { x: from.x + direction.x * length, y: from.y + direction.y * length };
  if (outward <= 0 || isInTrigger(portal, grid, from) || !isInTrigger(portal, grid, to)) {
    return length;
  }
  const edge = edgePoint(portal.side, grid, TRIGGER_DEPTH + 0.01, 0);
  const depth = (edge.x - from.x) * x + (edge.y - from.y) * y;
  return Math.max(0, depth / outward);
}
/** Whoever stands in the opening and pushes outward wants to go through, however it got there. */
export function isLeaving(portal: PortalDef, grid: Grid, pos: Vec2, direction: Vec2): boolean {
  const { x, y } = NORMALS[portal.side];
  return direction.x * x + direction.y * y > 0 && isInTrigger(portal, grid, pos);
}
