/** How evenly the pictures came during the last minute. */
export interface Rate {
  perSecond: number;
  /** So many came so much later than the others that the screen has shown the last one again. */
  late: number;
  longestMs: number;
}

const WINDOW_MS = 60_000;
const TELL_MS = 1000;
/** So many times as long as usual. One picture of the screen has been left out then. */
const LATE = 1.5;
/** After so long the page was behind another one. That is no picture that came too late. */
const AWAY_MS = 1000;

/** Takes the time of each picture that is drawn and sums up once in a second. */
export function createRate(): (nowMs: number) => Rate | undefined {
  /** When each picture came and how long after the one before. */
  let seen: { at: number; gap: number }[] = [];
  let last: number | undefined;
  let toldAt: number | undefined;
  return (nowMs) => {
    const gap = nowMs - (last ?? nowMs);
    last = nowMs;
    toldAt ??= nowMs;
    if (gap > 0 && gap < AWAY_MS) seen.push({ at: nowMs, gap });
    const since = nowMs - toldAt;
    if (since < TELL_MS) return undefined;
    const recent = seen.filter(({ at }) => at > nowMs - since).length;
    toldAt = nowMs;
    seen = seen.filter(({ at }) => at > nowMs - WINDOW_MS);
    const gaps = seen.map((picture) => picture.gap).sort((a, b) => a - b);
    const usual = gaps[gaps.length >> 1] ?? 0;
    return {
      perSecond: Math.round((recent * 1000) / since),
      late: gaps.filter((ms) => ms > usual * LATE).length,
      longestMs: Math.round(gaps.at(-1) ?? 0),
    };
  };
}
