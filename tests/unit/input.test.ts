import { describe, expect, it } from 'vitest';
import type { HoldModes } from '../../src/app/input/router.ts';
import { InputRouter } from '../../src/app/input/router.ts';
import type { Action } from '../../src/ui/bindings.ts';
import {
  actionOf,
  bind,
  DEFAULT_BINDINGS,
  isBindable,
  keyFrom,
  readBindings,
} from '../../src/ui/bindings.ts';

const router = (modes: Partial<HoldModes> = {}) =>
  new InputRouter(() => ({ sprint: 'hold', sneak: 'toggle', ...modes }));

describe('InputRouter', () => {
  it('sends only changes and everything again after a pause', () => {
    const input = router();
    expect(input.commands()).toHaveLength(3);
    expect(input.commands()).toEqual([]);
    input.press('KeyW', 'up');
    expect(input.commands()).toEqual([{ type: 'MoveInput', vector: { x: 0, y: -1 } }]);
    input.clear();
    expect(input.commands()).toEqual([
      { type: 'MoveInput', vector: { x: 0, y: 0 } },
      { type: 'SetSprint', on: false },
      { type: 'SetCrouch', on: false },
    ]);
  });

  it('ignores repeats and keeps two keys of one action apart', () => {
    const input = router();
    expect(input.press('KeyW', 'up')).toBe(true);
    expect(input.press('KeyW', 'up')).toBe(false);
    input.press('ArrowUp', 'up');
    expect(input.move).toEqual({ x: 0, y: -1 });
    input.release('KeyW');
    expect(input.move).toEqual({ x: 0, y: -1 });
    input.press('KeyS', 'down');
    expect(input.move).toEqual({ x: 0, y: 0 });
  });

  describe('counts a short press', () => {
    const moved = (input: InputRouter) =>
      input.commands().flatMap((command) => (command.type === 'MoveInput' ? [command.vector] : []));
    const tap = (input: InputRouter, ...actions: Action[]) => {
      for (const action of actions) {
        input.press(action, action);
        input.release(action);
      }
    };

    it('with one step, even if the key is already up again', () => {
      const input = router();
      input.commands();
      tap(input, 'up');
      expect(moved(input)).toEqual([{ x: 0, y: -1 }]);
      expect(moved(input)).toEqual([{ x: 0, y: 0 }]);
      expect(moved(input)).toEqual([]);
    });

    it('together with others, and the last one wins on its axis', () => {
      const input = router();
      input.commands();
      tap(input, 'up', 'right', 'down');
      expect(moved(input)).toEqual([{ x: 1, y: 1 }]);
      input.press('KeyA', 'left');
      tap(input, 'right', 'up');
      // What is held counts more.
      expect(moved(input)).toEqual([{ x: -1, y: -1 }]);
      expect(moved(input)).toEqual([{ x: -1, y: 0 }]);
    });

    it('not once more while the key stays down, and not against the stick', () => {
      const input = router();
      input.commands();
      input.press('KeyA', 'left');
      input.press('KeyD', 'right');
      expect(moved(input)).toEqual([]);
      input.clear();
      tap(input, 'up');
      input.grip('finger1', { x: 0, y: 1 });
      input.commands();
      input.release('finger1');
      expect(input.move).toEqual({ x: 0, y: 0 });
      expect(moved(input)).toEqual([{ x: 0, y: 0 }]);
      // Nor does a key from before bend the way of the stick.
      tap(input, 'right');
      input.grip('finger2', { x: 0, y: 1 });
      expect(moved(input)).toEqual([{ x: 0, y: 1 }]);
    });

    it('but not after a pause or a panel', () => {
      for (const stop of ['clear', 'halt'] as const) {
        const input = router();
        tap(input, 'up');
        input[stop]();
        expect(moved(input), stop).toEqual([{ x: 0, y: 0 }]);
      }
    });
  });

  it('lets the last moved device steer and falls back to the other', () => {
    const input = router();
    input.press('KeyW', 'up');
    input.grip('finger1', { x: 1, y: 0 });
    expect(input.move).toEqual({ x: 1, y: 0 });
    input.press('KeyA', 'left');
    expect(input.move).toEqual({ x: -1, y: -1 });
    input.steer('finger1', { x: 0.5, y: 0 });
    input.steer('finger1', { x: 0, y: 0 });
    expect(input.move).toEqual({ x: -1, y: -1 });
  });

  it('releases only the source that was lost', () => {
    const input = router();
    input.grip('finger1', { x: 1, y: 0 });
    input.press('finger2', 'sprint');
    input.press('ShiftLeft', 'sprint');
    input.release('finger2');
    expect(input.isOn('sprint')).toBe(true);
    input.release('ShiftLeft');
    expect(input.isOn('sprint')).toBe(false);
    expect(input.move).toEqual({ x: 1, y: 0 });
    expect(input.grip('finger3', { x: 0, y: 1 })).toBe(false);
    expect(input.move).toEqual({ x: 1, y: 0 });
  });

  it('takes the stick from a finger for good when everything is dropped', () => {
    const input = router();
    input.grip('finger1', { x: 1, y: 0 });
    expect(input.steer('finger1', { x: 0, y: 1 })).toBe(true);
    input.clear();
    expect(input.steer('finger1', { x: 0, y: 1 })).toBe(false);
    expect(input.move).toEqual({ x: 0, y: 0 });
    // The next finger need not wait until the first one is lifted.
    expect(input.grip('finger2', { x: -1, y: 0 })).toBe(true);
    input.release('finger1');
    expect(input.move).toEqual({ x: -1, y: 0 });
  });

  it('holds or toggles as chosen', () => {
    const input = router({ sprint: 'toggle', sneak: 'hold' });
    for (const on of [true, false]) {
      input.press('a', 'sprint');
      input.release('a');
      expect(input.isOn('sprint')).toBe(on);
    }
    input.press('b', 'sneak');
    expect(input.isOn('sneak')).toBe(true);
    input.release('b');
    expect(input.isOn('sneak')).toBe(false);
  });

  it('uses the last activated mode and falls back when it is released', () => {
    const input = router({ sprint: 'hold', sneak: 'hold' });
    input.press('c', 'sneak');
    input.press('shift', 'sprint');
    expect([input.isOn('sprint'), input.isOn('sneak')]).toEqual([true, false]);
    input.release('shift');
    expect([input.isOn('sprint'), input.isOn('sneak')]).toEqual([false, true]);
    input.press('shift', 'sprint');
    input.release('c');
    input.press('c', 'sneak');
    expect([input.isOn('sprint'), input.isOn('sneak')]).toEqual([false, true]);
    input.clear();
    expect([input.isOn('sprint'), input.isOn('sneak')]).toEqual([false, false]);
  });

  it('falls back to a toggled mode after the other mode is toggled off', () => {
    const input = router({ sprint: 'toggle', sneak: 'toggle' });
    input.press('c', 'sneak');
    input.release('c');
    input.press('shift', 'sprint');
    input.release('shift');
    expect([input.isOn('sprint'), input.isOn('sneak')]).toEqual([true, false]);
    input.press('shift', 'sprint');
    expect([input.isOn('sprint'), input.isOn('sneak')]).toEqual([false, true]);
  });

  it('stops for a panel of its own accord, but lets the cat stay down', () => {
    const input = router({ sprint: 'hold', sneak: 'toggle' });
    input.press('c', 'sneak');
    input.release('c');
    input.press('KeyA', 'left');
    input.grip('pointer-1', { x: 1, y: 0 });
    input.commands();
    input.halt();
    expect(input.move).toEqual({ x: 0, y: 0 });
    expect(input.isOn('sneak')).toBe(true);
    // Everything is sent again, because the game stood still in between.
    expect(input.commands()).toEqual([
      { type: 'MoveInput', vector: { x: 0, y: 0 } },
      { type: 'SetSprint', on: false },
      { type: 'SetCrouch', on: true },
    ]);
    // Nothing of this is held any more, whenever it comes up.
    expect(input.steer('pointer-1', { x: 0, y: 1 })).toBe(false);
    input.release('KeyA');
    expect(input.move).toEqual({ x: 0, y: 0 });
  });

  it('then goes on with a mode whose key is still down, but not with a button that is gone', () => {
    const input = router({ sprint: 'hold', sneak: 'hold' });
    input.press('KeyC', 'sneak');
    input.halt();
    expect(input.isOn('sneak')).toBe(true);
    input.release('KeyC');
    expect(input.isOn('sneak')).toBe(false);
    input.press('pointer-2', 'sneak');
    input.halt();
    expect(input.isOn('sneak')).toBe(false);
  });

  it('does not reactivate a held mode when a second source presses it', () => {
    const input = router({ sprint: 'hold', sneak: 'hold' });
    input.press('shift', 'sprint');
    input.press('c', 'sneak');
    input.commands();
    input.press('finger', 'sprint');
    input.release('finger');
    expect([input.isOn('sprint'), input.isOn('sneak')]).toEqual([false, true]);
    expect(input.commands()).toEqual([]);
    input.release('c');
    expect(input.commands()).toEqual([
      { type: 'SetSprint', on: true },
      { type: 'SetCrouch', on: false },
    ]);
  });
});

describe('bindings', () => {
  it('swap keys instead of sharing one', () => {
    const next = bind(DEFAULT_BINDINGS, 'map', { code: 'KeyE', label: 'E' });
    expect(next.map.code).toBe('KeyE');
    expect(next.interact.code).toBe('KeyM');
    expect(readBindings(JSON.parse(JSON.stringify(next)))).toEqual(next);
  });

  it('keep arrows and Escape', () => {
    expect(actionOf(DEFAULT_BINDINGS, 'ArrowLeft')).toBe('left');
    expect(actionOf(DEFAULT_BINDINGS, 'Escape')).toBe('pause');
    expect(actionOf(DEFAULT_BINDINGS, 'constructor')).toBeUndefined();
    for (const code of ['Escape', 'ArrowUp', 'Enter', 'F5', 'AltLeft', '']) {
      expect(isBindable(code)).toBe(false);
    }
    expect(actionOf(DEFAULT_BINDINGS, 'Space')).toBe('act');
  });

  it('fall back when damaged or double', () => {
    const double = { ...DEFAULT_BINDINGS, map: DEFAULT_BINDINGS.interact };
    const taken = { ...DEFAULT_BINDINGS, map: { code: 'Escape', label: 'Esc' } };
    for (const bad of [null, 7, [], {}, { ...DEFAULT_BINDINGS, map: 'KeyM' }, double, taken]) {
      expect(readBindings(bad)).toEqual(DEFAULT_BINDINGS);
    }
  });

  it('give a new action its usual key, or a free one if the player uses that already', () => {
    const before = Object.fromEntries(
      Object.entries(DEFAULT_BINDINGS).filter(([action]) => action !== 'bag'),
    );
    expect(readBindings(before)).toEqual(DEFAULT_BINDINGS);
    const moved = { ...before, up: { code: 'KeyI', label: 'I' } };
    const read = readBindings(moved);
    expect(read).toMatchObject(moved);
    expect(read.bag).toEqual({ code: 'KeyB', label: 'B' });
    const codes = Object.values(read).map(({ code }) => code);
    expect(new Set(codes).size).toBe(codes.length);
    // Not an empty entry, which is damaged.
    expect(readBindings({ ...moved, bag: undefined })).toEqual(DEFAULT_BINDINGS);
  });

  it('show what the layout prints', () => {
    expect(keyFrom({ code: 'KeyY', key: 'z' })).toEqual({ code: 'KeyY', label: 'Z' });
    expect(keyFrom({ code: 'ShiftRight', key: 'Shift' }).label).toBe('Shift');
    // It prints nothing, and an empty name would count as damaged.
    const space = keyFrom({ code: 'Space', key: ' ' });
    expect(space).toEqual({ code: 'Space', label: 'Leertaste' });
    const swapped = bind(DEFAULT_BINDINGS, 'map', space);
    expect(swapped.act).toEqual({ code: 'KeyM', label: 'M' });
    expect(readBindings(JSON.parse(JSON.stringify(swapped)))).toEqual(swapped);
  });
});
