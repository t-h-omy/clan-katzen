/** Pictures that come this soon after the last one are left out. */
const LEAST_MS = 9.2;

/**
 * Tells which pictures of the screen are drawn. One with 120 of them in a second gets every
 * second one: 60 that come steadily look calmer than 100 that come and go, and a phone that
 * draws half as much stays cool and keeps its speed. Up to 100 in a second are all drawn.
 */
export function createPace(): (timeMs: number) => boolean {
  let last = -Infinity;
  return (timeMs) => {
    if (timeMs - last < LEAST_MS) return false;
    last = timeMs;
    return true;
  };
}
