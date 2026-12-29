/** Repeatable scatter from whole numbers, 0 up to 1. Only for looks, never for rules. */
export function scatter(x: number, y: number, salt: number): number {
  let hash = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(salt, 0x9e3779b1);
  hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return ((hash ^ (hash >>> 16)) >>> 0) / 0x1_0000_0000;
}

/** Smooth hills between scattered points that lie `size` apart. */
export function hills(x: number, y: number, size: number, salt: number): number {
  const [column, row] = [Math.floor(x / size), Math.floor(y / size)];
  const [u, v] = [x / size - column, y / size - row];
  const [s, t] = [u * u * (3 - 2 * u), v * v * (3 - 2 * v)];
  const top = scatter(column, row, salt) * (1 - s) + scatter(column + 1, row, salt) * s;
  const low = scatter(column, row + 1, salt) * (1 - s) + scatter(column + 1, row + 1, salt) * s;
  return top * (1 - t) + low * t;
}
