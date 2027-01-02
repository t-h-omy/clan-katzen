import { APPEARANCE_OPTIONS } from './state.ts';
import type { Address, Appearance, GameplaySettings } from './state.ts';

export const APPRENTICE_SUFFIX = 'pfote';

export interface CreatorDraft {
  name: string;
  appearance: Appearance;
  address: Address;
  settings: GameplaySettings;
}

export const DEFAULT_APPEARANCE: Readonly<Appearance> = {
  baseColor: 'gray',
  pattern: 'solid',
  patternColor: 'white',
  leftEye: 'green',
  rightEye: 'green',
  furLength: 'short',
  body: 'standard',
  ears: 'pointed',
  tail: 'standard',
  whiteMarkings: 'none',
};

export const DEFAULT_SETTINGS: Readonly<GameplaySettings> = {
  difficulty: 'normal',
  huntAssist: false,
  combatAssist: false,
  aimAssist: true,
};

export function emptyDraft(): CreatorDraft {
  return {
    name: '',
    appearance: { ...DEFAULT_APPEARANCE },
    address: 'neutral',
    settings: { ...DEFAULT_SETTINGS },
  };
}

export type NameProblem = 'control' | 'length' | 'letters' | 'doubleSuffix' | 'taken';
export type NameResult =
  { ok: true; prefix: string; fullName: string } | { ok: false; problem: NameProblem };

function capitalize(prefix: string): string {
  const [first = '', ...rest] = Array.from(prefix);
  return (first === 'ß' ? 'ẞ' : first.toUpperCase()) + rest.join('');
}

const fold = (name: string) => name.normalize('NFC').toLowerCase();

/** Accepts a prefix or a full apprentice name and returns the normalized pair. */
export function parseName(input: string, takenNames: readonly string[]): NameResult {
  if (/\p{Cc}/u.test(input)) return { ok: false, problem: 'control' };
  let prefix = input.normalize('NFC').replace(/\s+/gu, '');
  const endsWithSuffix = () => fold(prefix).endsWith(APPRENTICE_SUFFIX);
  if (endsWithSuffix()) prefix = prefix.slice(0, -APPRENTICE_SUFFIX.length);
  if (endsWithSuffix()) return { ok: false, problem: 'doubleSuffix' };
  if (!/^\p{L}*$/u.test(prefix)) return { ok: false, problem: 'letters' };
  const { length } = Array.from(prefix);
  if (length < 2 || length > 16) return { ok: false, problem: 'length' };
  prefix = capitalize(prefix);
  const fullName = prefix + APPRENTICE_SUFFIX;
  if (takenNames.some((name) => fold(name) === fold(fullName))) {
    return { ok: false, problem: 'taken' };
  }
  return { ok: true, prefix, fullName };
}

export function isAppearance(value: unknown): value is Appearance {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  const options = Object.entries(APPEARANCE_OPTIONS);
  return (
    Object.keys(record).length === options.length &&
    options.every(([key, allowed]) => (allowed as readonly unknown[]).includes(record[key]))
  );
}

/** Raise when a pair below changes. */
export const COAT_PAIRS_VERSION = 1;
/**
 * Pattern colors that stay visible on each base at native size. Missing pairs are the same
 * color or too close to it. On tortoiseshell a color must stand out from black and from ginger.
 */
export const COAT_PAIRS: Readonly<
  Record<Appearance['baseColor'], readonly Appearance['patternColor'][]>
> = {
  black: ['white', 'gray', 'silver', 'ginger', 'cream'],
  white: ['black', 'gray', 'brown', 'ginger'],
  gray: ['black', 'white', 'silver', 'brown', 'ginger', 'cream'],
  silver: ['black', 'gray', 'brown', 'ginger'],
  brown: ['white', 'gray', 'silver', 'ginger', 'cream'],
  ginger: ['black', 'white', 'gray', 'silver', 'brown', 'cream'],
  cream: ['black', 'gray', 'brown', 'ginger'],
  tortoiseshell: ['white', 'gray', 'silver', 'cream'],
};

/** A solid coat ignores its pattern color. */
export function isCoatVisible(
  look: Pick<Appearance, 'baseColor' | 'pattern' | 'patternColor'>,
): boolean {
  return look.pattern === 'solid' || COAT_PAIRS[look.baseColor].includes(look.patternColor);
}

/** The same look with a pattern that can be seen. */
export const withVisibleCoat = (look: Appearance): Appearance => ({
  ...look,
  ...(!isCoatVisible(look) && { patternColor: COAT_PAIRS[look.baseColor][0] ?? look.patternColor }),
});

/** Draws whole numbers from 0 up to, not including, `limit`. Never a stream of the game. */
export type Roll = (limit: number) => number;

function pick<T>(items: readonly T[], roll: Roll): T {
  const item = items[roll(items.length)];
  if (item === undefined) throw new RangeError('Nothing to pick from');
  return item;
}

/** Any look whose pattern stays visible. */
export function rollAppearance(roll: Roll): Appearance {
  const rolled = Object.fromEntries(
    Object.entries(APPEARANCE_OPTIONS).map(([key, options]) => [key, pick<string>(options, roll)]),
  ) as unknown as Appearance;
  return { ...rolled, patternColor: pick(COAT_PAIRS[rolled.baseColor], roll) };
}

/** Another usable prefix than the current one. */
export function rollPrefix(
  prefixes: readonly string[],
  current: string,
  takenNames: readonly string[],
  roll: Roll,
): string {
  const now = parseName(current, []);
  const usable = prefixes.filter(
    (prefix) => parseName(prefix, takenNames).ok && !(now.ok && now.prefix === prefix),
  );
  return pick(usable, roll);
}

/** What a new game starts with. It suggests a name, so nobody has to think of one first. */
export const suggestedDraft = (
  prefixes: readonly string[],
  takenNames: readonly string[],
  roll: Roll,
): CreatorDraft => ({ ...emptyDraft(), name: rollPrefix(prefixes, '', takenNames, roll) });

/** Whether the player has changed anything since then. */
export function isDraftChanged(draft: CreatorDraft, start: CreatorDraft): boolean {
  const differs = <T extends object>(a: T, b: T) =>
    (Object.keys(a) as (keyof T)[]).some((key) => a[key] !== b[key]);
  return (
    draft.name !== start.name ||
    draft.address !== start.address ||
    differs(start.appearance, draft.appearance) ||
    differs(start.settings, draft.settings)
  );
}
