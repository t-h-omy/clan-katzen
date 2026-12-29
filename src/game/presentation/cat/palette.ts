import type { Appearance } from '../../core/state.ts';

/** Outline, shade, middle and light as 0xRRGGBB. */
export type Tones = readonly [outline: number, shade: number, middle: number, light: number];
export type SolidColor = Appearance['patternColor'];

export const FUR: Readonly<Record<SolidColor, Tones>> = {
  black: [0x101114, 0x1f2127, 0x31343d, 0x474c58],
  white: [0x6f6a66, 0xc4bfba, 0xeeebe4, 0xffffff],
  gray: [0x2a2e36, 0x4d545f, 0x6c7581, 0x8b95a1],
  silver: [0x4b5360, 0x8e99a6, 0xb6c1cb, 0xd9e1e7],
  brown: [0x24160f, 0x4a2f20, 0x6d4830, 0x8c6243],
  ginger: [0x4c1f0c, 0xa04a1b, 0xcf6d2a, 0xe9924a],
  cream: [0x6b4e30, 0xc49a6b, 0xe3c092, 0xf5dcb6],
};
/** Both halves of the tortoiseshell coat. */
export const TORTOISESHELL: readonly [SolidColor, SolidColor] = ['black', 'ginger'];

export const EYES: Readonly<Record<Appearance['leftEye'], number>> = {
  green: 0x7fd05a,
  blue: 0x62b4f0,
  amber: 0xe08a1e,
  yellow: 0xf4d944,
  gray: 0xb9c3c9,
};
export const PUPIL = 0x14110f;
export const EYELID = 0x1b1512;
export const NOSE = 0xb5605e;
export const INNER_EAR = 0xc98a80;
/** Optional rim for players who need more contrast against the ground. */
export const RIM = 0xfff4dc;
