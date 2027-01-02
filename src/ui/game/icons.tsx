const PATHS = {
  heart: 'M12 21 3 12a5.5 5.5 0 0 1 9-7 5.5 5.5 0 0 1 9 7z',
  bolt: 'M14 2 4 14h7l-1 8 10-12h-7z',
  prey: 'M3 16c0-5 4-8 9-8l2-4 3 4c3 1 4 4 4 6l-4 3H8c-3 0-3 4 1 4H7c-3 0-4-3-4-5z',
  moon: 'M15 2a10 10 0 1 0 7 14A9 9 0 0 1 15 2z',
  clear: 'M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM11 0h2v4h-2zm0 20h2v4h-2zM0 11h4v2H0zm20 0h4v2h-4z',
  cloudy: 'M7 19a5 5 0 0 1 0-10 6 6 0 0 1 11 1 4.5 4.5 0 0 1 0 9z',
  rain: 'M7 14a5 5 0 0 1 0-9 6 6 0 0 1 11 1 4 4 0 0 1 0 8zM7 16h2l-2 6H5zm5 0h2l-2 6h-2zm5 0h2l-2 6h-2z',
  fog: 'M3 5h18v3H3zm3 5h15v3H6zm-3 5h15v3H3zm5 5h12v2H8z',
  snow: 'M11 2h2v20h-2zM2 11h20v2H2zM5 6l1-1 13 13-1 1zM18 5l1 1L6 19l-1-1z',
  pause: 'M5 4h5v16H5zm9 0h5v16h-5z',
  save: 'M3 3h16l2 2v16H3zm4 1v6h10V4zm1 10v6h8v-6z',
  bag: 'M8 3h8l-2 4c4 2 7 6 7 10 0 3-3 4-9 4s-9-1-9-4c0-4 3-8 7-10zm1 6v2h6V9z',
  clock:
    'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm-1 2v6l4 3 1-2-3-2V7z',
  map: 'm3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zm6 0v12l6 2V7z',
  sprint: 'm3 5 8 7-8 7zm9 0 9 7-9 7z',
  sneak: 'M2 17c1-6 6-8 12-8l1-4 3 3h3l1 4-3 2v4h-3v-3H8v3H5v-3z',
  act: 'M12 11c4 0 7 4 6 7s-4 2-6 2-5 1-6-2 2-7 6-7zM4 8a2 3 0 1 0 .1 0zM9 3a2 3 0 1 0 .1 0zm6 0a2 3 0 1 0 .1 0zm5 5a2 3 0 1 0 .1 0z',
  nose: 'M5 10c1-4 13-4 14 0 0 3-3 6-6 6v3h-2v-3c-3 0-6-3-6-6zM6 1c3 2 0 3 1 5H5C4 4 6 3 5 1zm7 0c3 2 0 3 1 5h-2c-1-2 1-3 0-5zm7 0c3 2 0 3 1 5h-2c-1-2 1-3 0-5z',
  interact:
    'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  hand: 'M9 4a2 2 0 0 1 4 0v7l5 1c2 .4 3 1.6 3 3.5L20 23H10l-6-7.5c-1.2-1.6.8-3.8 2.6-2.6L9 14.5z',
  wind: 'm12 1 6 8h-4v14h-4V9H6zM4 13h2v9H4zm14 0h2v9h-2z',
  dot: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14z',
  leaf: 'M12 1c6 5 7 11 3 15l-2 1v6h-2v-6l-2-1C5 12 6 6 12 1z',
  cycle: 'M12 4a8 8 0 0 1 8 7h3l-5 6-5-6h4a5 5 0 1 0-1 5l2 2A8 8 0 1 1 12 4z',
  arrow: 'm12 2 8 18-8-4-8 4z',
  fold: 'm12 6 9 9-3 3-6-6-6 6-3-3z',
  dice: 'M4 2h16l2 2v16l-2 2H4l-2-2V4zM7 5a2 2 0 1 0 .1 0zm10 0a2 2 0 1 0 .1 0zm-5 5a2 2 0 1 0 .1 0zm-5 5a2 2 0 1 0 .1 0zm10 0a2 2 0 1 0 .1 0z',
  apprentice: 'M20 3c1 9-3 15-10 15-1 0-3 0-4-1l-2 4-2-1C4 12 9 9 14 8 7 8 4 11 3 14 2 7 9 3 20 3z',
  warrior:
    'M4 2c3 5 4 12 2 20h3C11 14 9 7 4 2zm6 0c3 5 4 12 2 20h3c2-8 0-15-5-20zm6 0c3 5 4 12 2 20h3c2-8 0-15-5-20z',
} as const;
export type IconName = keyof typeof PATHS;

/** Decoration. The word next to it or the label of its button carries the meaning. */
export const Icon = ({ name, turn = 0 }: { name: IconName; turn?: number }) => (
  <svg className={`icon ${name}`} viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[name]} transform={`rotate(${String(turn * 45)} 12 12)`} />
  </svg>
);
