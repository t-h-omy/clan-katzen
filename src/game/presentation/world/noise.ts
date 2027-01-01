/** Repeatable scatter from whole numbers, 0 up to 1. Only for looks, never for rules. */
export function scatter(x: number, y: number, salt: number): number {
  let hash = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(salt, 0x9e3779b1);
  hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return ((hash ^ (hash >>> 16)) >>> 0) / 0x1_0000_0000;
}

const smooth = (share: number) => share * share * (3 - 2 * share);
/** Smooth hills between scattered points that lie `size` apart. */
export function hills(x: number, y: number, size: number, salt: number): number {
  const [column, row] = [Math.floor(x / size), Math.floor(y / size)];
  const [s, t] = [smooth(x / size - column), smooth(y / size - row)];
  const top = scatter(column, row, salt) * (1 - s) + scatter(column + 1, row, salt) * s;
  const low = scatter(column, row + 1, salt) * (1 - s) + scatter(column + 1, row + 1, salt) * s;
  return top * (1 - t) + low * t;
}

/**
 * The same hills, a whole row at a time, `width` numbers that begin at `from`. Each point
 * between them is looked up only once, so the floor of a map takes a quarter of the time. The
 * next call fills the row anew.
 */
export function hillRows(
  from: number,
  width: number,
  size: number,
  salt: number,
): (y: number) => Float64Array {
  const first = Math.floor(from / size);
  const places = Array.from({ length: width }, (_, x) => (from + x) / size);
  const columns = Uint16Array.from(places, (place) => Math.floor(place) - first);
  const shares = Float64Array.from(places, (place) => smooth(place - Math.floor(place)));
  const points = Math.floor((from + width) / size) - first + 2;
  const [top, low, heights] = [points, points, width].map((length) => new Float64Array(length)) as [
    Float64Array,
    Float64Array,
    Float64Array,
  ];
  let known: number | undefined;
  return (y) => {
    const row = Math.floor(y / size);
    const t = smooth(y / size - row);
    if (row !== known) {
      known = row;
      for (let point = 0; point < points; point += 1) {
        top[point] = scatter(first + point, row, salt);
        low[point] = scatter(first + point, row + 1, salt);
      }
    }
    for (let x = 0; x < width; x += 1) {
      const [column, s] = [columns[x] as number, shares[x] as number];
      const above = (top[column] as number) * (1 - s) + (top[column + 1] as number) * s;
      const below = (low[column] as number) * (1 - s) + (low[column + 1] as number) * s;
      heights[x] = above * (1 - t) + below * t;
    }
    return heights;
  };
}
