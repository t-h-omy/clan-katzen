import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { connectSound } from '../../src/app/input/page-sound.ts';
import type { SoundPlayer } from '../../src/game/core/sound.ts';

/** As much of a page as the sound needs to know. */
class FakeElement {
  readonly #kinds: readonly string[];
  readonly #isOff: boolean;
  constructor(kinds: readonly string[], isOff = false) {
    this.#kinds = kinds;
    this.#isOff = isOff;
  }
  closest = (selector: string) =>
    selector.split(', ').some((kind) => this.#kinds.includes(kind)) ? this : null;
  getAttribute = () => (this.#isOff ? 'true' : null);
}
let page: EventTarget & { hidden: boolean; hasFocus: () => boolean };
let screen: EventTarget;
let log: string[];
let disconnect: () => void;

/** Something happens on the page. */
const happen = (type: string, fields: object = {}, on: EventTarget = screen) => {
  const event = new Event(type);
  for (const [name, value] of Object.entries(fields)) {
    Object.defineProperty(event, name, { value });
  }
  on.dispatchEvent(event);
  return log.splice(0);
};
const click = (...kinds: string[]) => happen('click', { target: new FakeElement(kinds) });

beforeEach(() => {
  screen = new EventTarget();
  page = Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true });
  log = [];
  vi.stubGlobal('window', screen);
  vi.stubGlobal('document', page);
  vi.stubGlobal('Element', FakeElement);
  const sound: Pick<SoundPlayer, 'wake' | 'setAway' | 'play'> = {
    wake: () => log.push('wake'),
    setAway: (isAway) => log.push(isAway ? 'away' : 'back'),
    play: (cue) => log.push(cue),
  };
  disconnect = connectSound(sound as SoundPlayer);
});
afterEach(() => {
  disconnect();
  vi.unstubAllGlobals();
});

it('every press wakes the sound, but a finger only as it leaves the screen', () => {
  expect(happen('keydown')).toEqual(['back', 'wake']);
  expect(happen('pointerdown', { pointerType: 'mouse' })).toEqual(['back', 'wake']);
  expect(happen('pointerdown', { pointerType: 'touch' })).toEqual([]);
  expect(happen('pointerup', { pointerType: 'touch' })).toEqual(['back', 'wake']);
});

it('buttons click, those that are off refuse, and those that steer are silent', () => {
  expect(click('button').at(-1)).toBe('press');
  expect(click('label').at(-1)).toBe('press');
  const off = new FakeElement(['button'], true);
  expect(happen('click', { target: off }).at(-1)).toBe('refused');
  expect(click('button', '.touch')).toEqual(['back', 'wake']);
  // The new loudness is heard as soon as the slider rests.
  expect(click('label', '.slider')).toEqual(['back', 'wake']);
  expect(click('p')).toEqual(['back', 'wake']);
});

it('another window silences the game, whether it covers this one or not', () => {
  expect(happen('blur')).toEqual(['away']);
  expect(happen('focus')).toEqual(['back']);
  page.hidden = true;
  expect(happen('visibilitychange', {}, page)).toEqual(['away']);
  page.hidden = false;
  expect(happen('visibilitychange', {}, page)).toEqual(['back']);
  // In sight again, while the player still works somewhere else.
  page.hasFocus = () => false;
  expect(happen('visibilitychange', {}, page)).toEqual(['away']);
});

it('a page that begins behind another one waits, and nothing is left at the end', () => {
  page.hidden = true;
  const states: boolean[] = [];
  const stop = connectSound({
    setAway: (isAway: boolean) => states.push(isAway),
  } as unknown as SoundPlayer);
  expect(states).toEqual([true]);
  stop();
  disconnect();
  expect([happen('blur'), happen('keydown'), click('button')]).toEqual([[], [], []]);
  expect(states).toEqual([true]);
});
