import { text } from '../game/content/de.ts';

/** Hours and minutes, as the HUD shows them. */
export const clockText = (minute: number): string =>
  [Math.floor(minute / 60) % 24, Math.floor(minute) % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');

/** Time spent playing, in whole minutes. */
export function playedText(ms: number): string {
  const total = Math.floor(ms / 60_000);
  const minutes = total % 60;
  if (total < 60) return text('slots.minutes', { minutes });
  return text('slots.hours', { hours: Math.floor(total / 60), minutes });
}
