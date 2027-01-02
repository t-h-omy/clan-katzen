import type { Command } from '../../game/core/commands.ts';
import type { Vec2 } from '../../game/core/state.ts';
import type { Action } from '../../ui/bindings.ts';

const AXES: Partial<Record<Action, Vec2>> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};
const HOLDABLE = ['sprint', 'sneak'] as const;
type Holdable = (typeof HOLDABLE)[number];
export type HoldModes = Record<Holdable, 'hold' | 'toggle'>;

export const isHoldable = (action: Action): action is Holdable =>
  HOLDABLE.some((holdable) => holdable === action);
/** The touch buttons name their sources like this. */
const FINGER = 'pointer-';

/**
 * Merges keys, stick and buttons into commands. A source is one key or one finger, so
 * losing a finger never releases what another one holds.
 */
export class InputRouter {
  readonly #held = new Map<string, Action>();
  /** Directions pressed since the last step. They count, even if they are already up again. */
  #tapped: Action[] = [];
  readonly #latched = new Set<Holdable>();
  readonly #modes: () => HoldModes;
  #lastMode: Holdable | undefined;
  #stick: { source: string; vector: Vec2 } | undefined;
  /** The device that moved last while not neutral steers. */
  #steering: 'keys' | 'stick' = 'keys';
  /** Undefined after a pause, because the session has forgotten everything too. */
  #sent: { move: Vec2; sprint: boolean; sneak: boolean } | undefined;

  constructor(modes: () => HoldModes) {
    this.#modes = modes;
  }

  /** False when this source already holds something, as key repeats do. */
  press(source: string, action: Action): boolean {
    if (this.#held.has(source)) return false;
    const alreadyRequested = isHoldable(action) && this.#requested(action);
    this.#held.set(source, action);
    if (AXES[action]) {
      this.#steering = 'keys';
      this.#tapped.push(action);
    }
    if (isHoldable(action) && this.#modes()[action] === 'toggle') {
      if (!this.#latched.delete(action)) this.#latched.add(action);
    }
    if (isHoldable(action) && !alreadyRequested && this.#requested(action)) this.#lastMode = action;
    return true;
  }

  /** A finger takes the stick, unless another one holds it. */
  grip(source: string, vector: Vec2): boolean {
    this.#stick ??= { source, vector };
    return this.steer(source, vector);
  }

  /** False when this finger no longer holds the stick. Only a new press takes it again. */
  steer(source: string, vector: Vec2): boolean {
    if (this.#stick?.source !== source) return false;
    this.#stick = { source, vector };
    if (vector.x !== 0 || vector.y !== 0) this.#steering = 'stick';
    return true;
  }

  release(source: string): void {
    this.#held.delete(source);
    if (this.#stick?.source === source) this.#stick = undefined;
  }

  clear(): void {
    this.#held.clear();
    this.#tapped = [];
    this.#latched.clear();
    this.#lastMode = undefined;
    this.#stick = undefined;
    this.#sent = undefined;
  }

  /**
   * Stops the cat but lets it stay down, for a panel that nobody has asked for. A button
   * goes away under its finger, so only a key can report later that it has come up.
   */
  halt(): void {
    for (const [source, action] of this.#held) {
      if (!isHoldable(action) || source.startsWith(FINGER)) this.#held.delete(source);
    }
    this.#tapped = [];
    this.#stick = undefined;
    this.#sent = undefined;
  }

  /** Ends what a press has switched on. A key that is held down goes on. */
  relax(action: Holdable): void {
    this.#latched.delete(action);
  }

  #requested(action: Holdable): boolean {
    if (this.#modes()[action] === 'toggle') return this.#latched.has(action);
    return [...this.#held.values()].includes(action);
  }

  isOn(action: Holdable): boolean {
    if (!this.#requested(action)) return false;
    const other = action === 'sprint' ? 'sneak' : 'sprint';
    return !this.#requested(other) || this.#lastMode === action;
  }

  get move(): Vec2 {
    const keys = { x: 0, y: 0 };
    for (const action of new Set(this.#held.values())) {
      const axis = AXES[action];
      keys.x += axis?.x ?? 0;
      keys.y += axis?.y ?? 0;
    }
    const stick = this.#stick?.vector ?? { x: 0, y: 0 };
    const [first, second] = this.#steering === 'stick' ? [stick, keys] : [keys, stick];
    return first.x === 0 && first.y === 0 ? second : first;
  }

  /** Where to go with the next step: what is held, or else the last short press on each axis. */
  #taken(): Vec2 {
    const move = { ...this.move };
    const held = new Set(this.#held.values());
    for (const action of this.#tapped.splice(0).reverse()) {
      const axis = AXES[action];
      if (this.#steering === 'stick' || held.has(action) || !axis) continue;
      if (move.x === 0) move.x = axis.x;
      if (move.y === 0) move.y = axis.y;
    }
    return move;
  }

  /** What changed since the last call. */
  commands(): Command[] {
    const now = { move: this.#taken(), sprint: this.isOn('sprint'), sneak: this.isOn('sneak') };
    const before = this.#sent;
    this.#sent = now;
    const changed: Command[] = [];
    if (before?.move.x !== now.move.x || before.move.y !== now.move.y) {
      changed.push({ type: 'MoveInput', vector: now.move });
    }
    if (before?.sprint !== now.sprint) changed.push({ type: 'SetSprint', on: now.sprint });
    if (before?.sneak !== now.sneak) changed.push({ type: 'SetCrouch', on: now.sneak });
    return changed;
  }
}
