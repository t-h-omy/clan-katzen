import type { TextKey } from '../../game/content/de.ts';
import { text } from '../../game/content/de.ts';
import type { Appearance } from '../../game/core/state.ts';

type Field = keyof Appearance;
const PREFIX = {
  baseColor: 'fur',
  pattern: 'pattern',
  patternColor: 'fur',
  leftEye: 'eye',
  rightEye: 'eye',
  furLength: 'furLength',
  body: 'body',
  ears: 'ears',
  tail: 'tail',
  whiteMarkings: 'whiteMarkings',
} as const satisfies Record<Field, string>;

/** A unit test checks that every option has a text. */
export const lookKey = (field: Field, value: string) => `${PREFIX[field]}.${value}` as TextKey;
export const lookText = (field: Field, value: string) => text(lookKey(field, value));
