export const DIRECTIONS = ['south', 'east', 'north', 'west'] as const;
export type Direction = (typeof DIRECTIONS)[number];

/** Frames per pose. Actions of later packages join here. */
export const POSE_FRAMES = {
  idle: 4,
  walk: 6,
  run: 6,
  crouch: 4,
  pounce: 5,
  eat: 4,
  sleep: 2,
  groom: 4,
  sit: 2,
  listen: 2,
  greet: 2,
} as const;
export type Pose = keyof typeof POSE_FRAMES;

/** Paw offset forward and up. */
type Paw = readonly [forward: number, up: number];

/** Offsets from the standing rig in logical pixels. */
export interface PoseShape {
  /** Height of hip and chest. */
  hip: number;
  chest: number;
  /** Distance between hip and chest relative to standing. */
  stretch: number;
  head: readonly [forward: number, side: number, up: number];
  /** How far each ear turns to its side, from 0 to 1. */
  ears: readonly [right: number, left: number];
  /** Order: front right, front left, hind right, hind left. */
  paws: readonly [Paw, Paw, Paw, Paw];
  /** Tail rise in radians from straight back, and sideways bend per segment. */
  tail: readonly [rise: number, bend: number];
  eyesClosed: boolean;
  /** Whole body above the ground. */
  airborne: number;
}

const still: Paw = [0, 0];
const standing: PoseShape = {
  hip: 0,
  chest: 0,
  stretch: 1,
  head: [0, 0, 0],
  ears: [0, 0],
  paws: [still, still, still, still],
  tail: [0.5, 0.12],
  eyesClosed: false,
  airborne: 0,
};
const at = <T>(values: readonly T[], index: number): T => {
  const value = values[index];
  if (value === undefined) throw new RangeError(`Frame ${index}`);
  return value;
};

/** One paw in a gait: on the ground it moves back evenly, then it swings forward. */
function step(phase: number, reach: number, lift: number): Paw {
  const cycle = phase - Math.floor(phase);
  if (cycle < 0.5) return [reach * (1 - 4 * cycle), 0];
  const swing = (cycle - 0.5) * 2;
  return [reach * (2 * swing - 1), lift * Math.sin(Math.PI * swing)];
}
/** Diagonal pairs move together, with the hind paws slightly late. */
function gait(phase: number, reach: number, lift: number): PoseShape['paws'] {
  return [
    step(phase, reach, lift),
    step(phase + 0.5, reach, lift),
    step(phase + 0.42, reach, lift),
    step(phase + 0.92, reach, lift),
  ];
}

const sitting: PoseShape = {
  ...standing,
  hip: -4,
  chest: 2.6,
  stretch: 0.6,
  head: [-2.4, 0, 2.4],
  paws: [
    [1, 0],
    [1, 0],
    [2, 0],
    [2, 0],
  ],
  tail: [-0.12, 0.5],
};

export function poseShape(pose: Pose, frame: number): PoseShape {
  const count = POSE_FRAMES[pose];
  const phase = (frame % count) / count;
  const wave = Math.sin(2 * Math.PI * phase);
  switch (pose) {
    case 'idle':
      return {
        ...standing,
        chest: wave * 0.35,
        head: [0, 0, wave * 0.5],
        tail: [0.5 + wave * 0.12, 0.12 + wave * 0.12],
      };
    case 'walk':
      return {
        ...standing,
        hip: Math.sin(4 * Math.PI * phase) * 0.4,
        chest: -Math.sin(4 * Math.PI * phase) * 0.4,
        head: [0.4, 0, -0.6 + Math.sin(4 * Math.PI * phase) * 0.4],
        paws: gait(phase, 2.8, 2),
        tail: [0.35, wave * 0.2],
      };
    case 'run': {
      // Both front paws reach while the hind pair pushes.
      const front = step(phase, 5, 2.4);
      const frontLate = step(phase - 0.08, 5, 2.4);
      const hind = step(phase + 0.5, 5, 2.4);
      const hindLate = step(phase + 0.42, 5, 2.4);
      return {
        ...standing,
        hip: -0.8 + wave * 0.9,
        chest: -1 - wave * 0.9,
        stretch: 1.08 + Math.cos(2 * Math.PI * phase) * 0.14,
        head: [1.4, 0, -2.2],
        paws: [front, frontLate, hind, hindLate],
        tail: [0.12, wave * 0.1],
        airborne: Math.max(0, wave) * 1.2,
      };
    }
    case 'crouch':
      return {
        ...standing,
        hip: -2.6,
        chest: -3.4,
        stretch: 1.08,
        head: [1.6, 0, -4.6],
        paws: gait(phase, 1.8, 1),
        tail: [-0.12, wave * 0.22],
      };
    case 'pounce':
      return {
        ...standing,
        ...at<Partial<PoseShape>>(
          [
            { hip: -2, chest: -4, stretch: 0.8, head: [0.4, 0, -5], tail: [0.1, 0.2] },
            {
              hip: -0.5,
              chest: 1.5,
              stretch: 1.15,
              head: [1, 0, 0.5],
              paws: [[3, 4], [3, 4], still, still],
              airborne: 1.5,
            },
            {
              stretch: 1.3,
              head: [2, 0, -1.5],
              paws: [
                [5, 3],
                [5, 3],
                [-5, 3],
                [-5, 3],
              ],
              tail: [0.1, 0],
              airborne: 5,
            },
            {
              hip: 1.5,
              chest: -2,
              stretch: 1.1,
              head: [1.5, 0, -3.5],
              paws: [
                [3, 0],
                [3, 0],
                [-2, 3],
                [-2, 3],
              ],
              airborne: 1.5,
            },
            { hip: -1.4, chest: -2.6, stretch: 0.95, head: [1, 0, -4] },
          ],
          frame % count,
        ),
      };
    case 'eat':
      return {
        ...standing,
        hip: -1,
        chest: -3.2,
        head: [1.6, 0, -7 + (frame % 2) * 1.1],
        tail: [-0.05, 0.25],
      };
    case 'sleep':
      return {
        ...standing,
        hip: -5 + phase * 0.6,
        chest: -5.2 + phase * 0.8,
        stretch: 0.82,
        head: [-1.4, 0.8, -8.8],
        paws: [
          [0.5, 0],
          [0.5, 0],
          [2.4, 0],
          [2.4, 0],
        ],
        tail: [-0.12, 0.62],
        eyesClosed: true,
      };
    case 'greet':
      // Tail up, as cats say that they like somebody.
      return { ...standing, head: [0.6, 0, 1 + phase * 0.8], tail: [1.3, 0.1 + phase * 0.16] };
    case 'sit':
      return { ...sitting, head: [-2.4, 0, 2.4 + phase * 0.8] };
    case 'listen':
      return frame % 2 === 0
        ? { ...sitting, head: [-2.4, 0.5, 2.8], ears: [1, 0] }
        : { ...sitting, head: [-2.4, -0.5, 2.8], ears: [0, 1] };
    case 'groom':
      // Licks the raised right front paw.
      return {
        ...sitting,
        head: [-1.4, 1, -0.6 + (frame % 2)],
        paws: [
          [3.4, 6 + (frame % 2)],
          [1, 0],
          [2, 0],
          [2, 0],
        ],
        eyesClosed: true,
      };
  }
}
