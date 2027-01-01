import { text } from '../game/content/de.ts';

export const ACTIONS = [
  'up',
  'down',
  'left',
  'right',
  'sprint',
  'sneak',
  'scent',
  'act',
  'interact',
  'cycle',
  'map',
  'bag',
  'quests',
  'track',
  'pause',
] as const;
export type Action = (typeof ACTIONS)[number];

/** `code` is the place on the keyboard, `label` what the player's layout prints there. */
export interface Key {
  code: string;
  label: string;
}
export type Bindings = Readonly<Record<Action, Key>>;

export const DEFAULT_BINDINGS: Bindings = {
  up: { code: 'KeyW', label: 'W' },
  down: { code: 'KeyS', label: 'S' },
  left: { code: 'KeyA', label: 'A' },
  right: { code: 'KeyD', label: 'D' },
  sprint: { code: 'ShiftLeft', label: 'Shift' },
  sneak: { code: 'KeyC', label: 'C' },
  scent: { code: 'KeyQ', label: 'Q' },
  act: { code: 'Space', label: text('key.space') },
  interact: { code: 'KeyE', label: 'E' },
  cycle: { code: 'Tab', label: 'Tab' },
  map: { code: 'KeyM', label: 'M' },
  bag: { code: 'KeyI', label: 'I' },
  quests: { code: 'KeyJ', label: 'J' },
  track: { code: 'KeyF', label: 'F' },
  pause: { code: 'KeyP', label: 'P' },
};

/** Always work and cannot be taken, so nobody locks themselves out. */
export const FIXED_KEYS: Readonly<Record<string, Action>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  Escape: 'pause',
};
/** Needed by buttons, the system or the browser. */
const RESERVED = /^(Enter|Meta.*|Control.*|Alt.*|ContextMenu|F\d+|Unidentified|)$/;

export const isBindable = (code: string): boolean => !(code in FIXED_KEYS) && !RESERVED.test(code);

export const actionOf = (bindings: Bindings, code: string): Action | undefined =>
  Object.hasOwn(FIXED_KEYS, code)
    ? FIXED_KEYS[code]
    : ACTIONS.find((action) => bindings[action].code === code);

export function keyFrom({ code, key }: { code: string; key: string }): Key {
  if (code === 'Space') return DEFAULT_BINDINGS.act;
  const label = key.length === 1 ? key.toUpperCase() : code.replace(/(Left|Right)$/, '');
  return { code, label };
}

/** Gives the key to `action`. Its former owner takes the old key of `action` in exchange. */
export function bind(bindings: Bindings, action: Action, key: Key): Bindings {
  const owner = actionOf(bindings, key.code);
  const next = { ...bindings, [action]: key };
  if (owner && owner !== action) next[owner] = bindings[action];
  return next;
}

/** Letters that sit in the same place on German, English and French keyboards. */
const SPARE = Array.from('BGHJKLNOPRTUVXCDEFIS');
/** The usual key of an action, or a free one if the player gave that key away. */
function freeKey(action: Action, taken: ReadonlySet<unknown>): Key | undefined {
  const usual = DEFAULT_BINDINGS[action];
  if (!taken.has(usual.code)) return usual;
  const label = SPARE.find((letter) => !taken.has(`Key${letter}`));
  return label === undefined ? undefined : { code: `Key${label}`, label };
}

/**
 * Damaged or double bindings fall back together, because a mix could collide. An
 * action that is newer than the stored set only adds its own key.
 */
export function readBindings(stored: unknown): Bindings {
  if (typeof stored !== 'object' || stored === null) return DEFAULT_BINDINGS;
  const found = { ...stored } as Partial<Record<Action, Partial<Record<keyof Key, unknown>>>>;
  const taken = new Set(ACTIONS.map((action) => found[action]?.code));
  for (const action of ACTIONS) {
    if (Object.hasOwn(found, action)) continue;
    const key = freeKey(action, taken);
    if (!key) return DEFAULT_BINDINGS;
    found[action] = key;
    taken.add(key.code);
  }
  const keys = ACTIONS.map((action): Key | undefined => {
    const { code, label } = found[action] ?? {};
    if (typeof code !== 'string' || typeof label !== 'string') return undefined;
    const isUsable = /^\w{1,20}$/.test(code) && isBindable(code) && /^\S{1,20}$/u.test(label);
    return isUsable ? { code, label } : undefined;
  });
  const isComplete = keys.every((key) => key !== undefined);
  if (!isComplete || new Set(keys.map(({ code }) => code)).size < keys.length) {
    return DEFAULT_BINDINGS;
  }
  return Object.fromEntries(
    ACTIONS.map((action, index) => [action, keys[index]]),
  ) as unknown as Bindings;
}
