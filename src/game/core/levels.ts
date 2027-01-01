/** How many thresholds a value has reached. A skill starts at level one, because its first is 0. */
export const reached = (value: number, thresholds: readonly number[]): number =>
  thresholds.filter((from) => value >= from).length;
