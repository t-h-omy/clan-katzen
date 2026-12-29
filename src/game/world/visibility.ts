import type { Vec2 } from '../core/state.ts';

/** Largest view in tiles, and how far the camera may be off the player. */
const HALF_VIEW = 15;
const CAMERA_OFFSET = 3;
/** Room for sprites that reach into the view, and for camera shake. */
const OVERHANG = 1.5;
/** Animals and enemies never appear closer than this. */
export const SPAWN_DISTANCE = 12;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
const isOutside = (length: number, player: number, point: number) =>
  point < clamp(player - CAMERA_OFFSET, HALF_VIEW, length - HALF_VIEW) - HALF_VIEW - OVERHANG ||
  point > clamp(player + CAMERA_OFFSET, HALF_VIEW, length - HALF_VIEW) + HALF_VIEW + OVERHANG;

/** True when no permitted camera position on any screen can show the point. */
export function isHidden(
  { width, height }: { width: number; height: number },
  player: Vec2,
  point: Vec2,
): boolean {
  return isOutside(width, player.x, point.x) || isOutside(height, player.y, point.y);
}
export function canSpawn(
  size: { width: number; height: number },
  player: Vec2,
  point: Vec2,
): boolean {
  const [dx, dy] = [point.x - player.x, point.y - player.y];
  return dx * dx + dy * dy >= SPAWN_DISTANCE ** 2 && isHidden(size, player, point);
}
