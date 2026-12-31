import type { Vec2 } from '../../game/core/state.ts';
import { setAim } from '../../ui/aim.ts';
import { SETTLE_MS } from '../../ui/parts.tsx';

/** Two presses this close together, in pixels, aim at the same spot. */
const SPOT = 40;
/** A finger that stays this long only rests. Firefox gives no click after a long press either. */
const REST_MS = 1000;
/** The click of a key follows at once. */
const KEY_MS = 50;

/** What a press there would act on right now. Undefined where it always means the same. */
export type AimAt = (part: Element | null, x: number, y: number) => string | undefined;

interface Press extends Vec2 {
  /** The button or label, or whatever else lay there. */
  part: Element | null;
  /** The dialog or screen that it began on. Null is the running game. */
  layer: Element | null;
  /** What it was meant for when it began. */
  aim: string | undefined;
  at: number;
  /** Another finger was down as well. Browsers give a click only to one that stays alone. */
  isShared: boolean;
}

const elementOf = (target: EventTarget | null) => (target instanceof Element ? target : null);
const layerOf = (element: Element | null) =>
  element?.closest('dialog, .screen, .title, .turn-hint') ?? null;
const partOf = (element: Element | null) => element?.closest('button, label') ?? element;
const isSameSpot = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y) < SPOT;

/**
 * A press belongs to the screen that it began on. When something opens or closes under a
 * resting finger or a held key, that press reaches nothing on the new screen. In the world
 * it keeps its aim, whatever the button says once the finger lifts. The second half of a
 * double press reaches nothing if it would do something else. Returns the way to stop.
 */
export function guardPresses(aimAt: AimAt): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  const down = new Map<number, Press>();
  /** Went up last. If a click follows soon, it is from this press. */
  let lifted: Press | undefined;
  let liftedAt = 0;
  /** The last press that counted. */
  let counted: Press | undefined;
  /** Enter or the space bar. Only the space bar presses on its way up. */
  let key: (Pick<Press, 'layer' | 'aim' | 'at'> & { upAt?: number }) | undefined;

  /** Something else has come up where the first half was, so the second was not meant for it. */
  const isSecondHalf = (press: Press) => {
    if (!counted || press.at - counted.at >= SETTLE_MS || !isSameSpot(counted, press)) return false;
    const { x, y, part, aim } = counted;
    const now = partOf(document.elementFromPoint(x, y));
    return now !== part || aimAt(now, x, y) !== aim;
  };

  window.addEventListener(
    'pointerdown',
    (event) => {
      const element = elementOf(event.target);
      const { clientX: x, clientY: y, timeStamp: at } = event;
      // The first finger on the screen proves that no other one is left.
      if (event.isPrimary) down.clear();
      for (const other of down.values()) other.isShared = true;
      const [part, layer] = [partOf(element), layerOf(element)];
      const press = { part, layer, aim: aimAt(part, x, y), x, y, at, isShared: down.size > 0 };
      down.set(event.pointerId, press);
      // Touch buttons act at once. The stick may be needed right after closing a panel.
      if (element?.closest('button') && isSecondHalf(press)) event.stopPropagation();
    },
    { signal, capture: true },
  );
  window.addEventListener('pointercancel', ({ pointerId }) => down.delete(pointerId), { signal });
  window.addEventListener(
    'pointerup',
    ({ pointerId, clientX, clientY, timeStamp }) => {
      const press = down.get(pointerId);
      down.delete(pointerId);
      lifted = press;
      liftedAt = timeStamp;
      // While a thumb steers, another finger must still be able to press buttons and places.
      if (!press?.isShared || timeStamp - press.at > REST_MS) return;
      if (!isSameSpot(press, { x: clientX, y: clientY })) return;
      const element = document.elementFromPoint(clientX, clientY);
      // The press of the other finger may have moved something else here, also in a menu.
      if (partOf(element) !== press.part) return;
      const click = { bubbles: true, cancelable: true, detail: 1, clientX, clientY };
      element?.dispatchEvent(new MouseEvent('click', click));
    },
    { signal },
  );
  window.addEventListener(
    'click',
    (event) => {
      if (event.detail === 0) {
        // Assistive technology clicks without a pointer as well, but also without a key.
        const isFromKey = key && event.timeStamp - (key.upAt ?? key.at) < KEY_MS;
        if (isFromKey && key?.aim !== undefined) setAim(event, key.aim);
        return;
      }
      const press = lifted;
      if (!press || event.timeStamp - liftedAt > REST_MS) return;
      lifted = undefined;
      const target = elementOf(event.target);
      // Parts of the HUD come up or move while the game runs, also under a finger. In a menu
      // the browser may choose the button next to the finger.
      const isElsewhere =
        layerOf(target) !== press.layer || (press.layer === null && partOf(target) !== press.part);
      if (isElsewhere || isSecondHalf(press)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      counted = { ...press, at: event.timeStamp };
      if (press.aim !== undefined) setAim(event, press.aim);
    },
    { signal, capture: true },
  );

  window.addEventListener(
    'contextmenu',
    (event) => {
      // Some systems ask for the menu while the button is down, others once it is up.
      const isFresh = event.timeStamp - liftedAt <= REST_MS;
      const press = [...down.values()].at(-1) ?? (isFresh ? lifted : undefined);
      if (!press || layerOf(elementOf(event.target)) === press.layer) return;
      event.preventDefault();
      event.stopPropagation();
    },
    { signal, capture: true },
  );

  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') {
        // Whoever moves on in between does mean the next press. A space bar that is down has
        // still to press.
        if (!event.repeat && key) key.at = -Infinity;
        return;
      }
      const { timeStamp: at } = event;
      const part = partOf(elementOf(event.target));
      const [layer, aim] = [layerOf(part), aimAt(part, 0, 0)];
      const isElsewhere = key !== undefined && key.layer !== layer;
      if (event.repeat) {
        // A held Enter would press the same button again and again.
        if (isElsewhere || event.key === 'Enter') event.preventDefault();
      } else if (key && at - key.at < SETTLE_MS && (isElsewhere || key.aim !== aim)) {
        event.preventDefault();
      } else key = { layer, aim, at };
    },
    { signal, capture: true },
  );
  window.addEventListener(
    'keyup',
    ({ key: name, timeStamp }) => {
      if (name === ' ' && key) key.upAt = timeStamp;
    },
    { signal, capture: true },
  );
  return () => {
    controller.abort();
  };
}
