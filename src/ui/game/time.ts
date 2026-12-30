/** Hours and minutes, as the HUD shows them. */
export const clockText = (minute: number): string =>
  [Math.floor(minute / 60) % 24, Math.floor(minute) % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
