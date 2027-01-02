import type { PointerEvent, ReactNode } from 'react';
import { memo, useRef } from 'react';
import { text } from '../../game/content/de.ts';
import type { Vec2 } from '../../game/core/state.ts';
import type { Action } from '../bindings.ts';
import type { IconName } from './icons.tsx';
import { Icon } from './icons.tsx';
import type { Play, PlayView } from './port.ts';
import { sameFor } from './same.ts';
import { thingName } from './things.tsx';

const sourceOf = ({ pointerId }: PointerEvent) => `pointer-${String(pointerId)}`;
const CENTRE: Vec2 = { x: 0, y: 0 };
/** Pixels that the knob moves from the middle to the rim. */
const SWING = 32;
const SEEN = ['scent', 'sprint', 'sneak', 'targets', 'target', 'quarry', 'jumpLock'] as const;
type Seen = Pick<PlayView, (typeof SEEN)[number]>;

/** Where the finger is on the stick. The rim has length 1. */
const vectorOf = ({ currentTarget, clientX, clientY }: PointerEvent) => {
  const box = currentTarget.getBoundingClientRect();
  const radius = box.width / 2;
  const x = (clientX - box.left) / radius - 1;
  const y = (clientY - box.top) / radius - 1;
  const length = Math.max(1, Math.hypot(x, y));
  return { x: x / length, y: y / length };
};

const shiftTo = ({ x, y }: Vec2) =>
  `translate(${String(Math.round(x * SWING))}px, ${String(Math.round(y * SWING))}px)`;

function Stick({ play }: { play: Play }) {
  const knob = useRef<HTMLSpanElement>(null);
  const finger = useRef<number>(undefined);
  /** The knob follows the finger by itself, because nothing else in the display does. */
  const show = (at: Vec2) => {
    if (knob.current) knob.current.style.transform = shiftTo(at);
  };
  const forget = () => {
    finger.current = undefined;
    show(CENTRE);
  };
  const letGo = (event: PointerEvent) => {
    if (finger.current !== event.pointerId) return;
    forget();
    play.release(sourceOf(event));
  };
  return (
    <div
      className="stick"
      role="img"
      aria-label={text('touch.stick')}
      onPointerDown={(event) => {
        const vector = vectorOf(event);
        if (!play.grip(sourceOf(event), vector)) return;
        finger.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        show(vector);
      }}
      onPointerMove={(event) => {
        if (finger.current !== event.pointerId) return;
        const vector = vectorOf(event);
        if (play.steer(sourceOf(event), vector)) show(vector);
        // Turning the device takes the stick away from the finger.
        else forget();
      }}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      onLostPointerCapture={letGo}
    >
      <span ref={knob} className="knob" style={{ transform: shiftTo(CENTRE) }} />
    </div>
  );
}

function TouchButton({
  play,
  action,
  icon,
  label,
  on,
  aim,
  isLit = false,
  isLocked = false,
  disabled = false,
  children,
}: {
  play: Play;
  action: Action;
  icon: IconName;
  label: string;
  on?: boolean;
  /** What it would act on now. A double tap acts on nothing else. */
  aim?: string | undefined;
  /** It would do something worthwhile right now. */
  isLit?: boolean;
  /** Not possible now. A press still says why. */
  isLocked?: boolean;
  disabled?: boolean;
  children?: ReactNode;
}) {
  const hasActed = useRef(false);
  const letGo = (event: PointerEvent) => {
    play.release(sourceOf(event));
  };
  return (
    <button
      type="button"
      className={isLit ? `${action} lit` : action}
      aria-label={label}
      aria-pressed={on}
      aria-disabled={isLocked || undefined}
      data-aim={aim}
      disabled={disabled}
      onPointerDown={(event) => {
        // This throws for an imitated pointer, so only the click that follows acts.
        event.currentTarget.setPointerCapture(event.pointerId);
        hasActed.current = true;
        play.press(sourceOf(event), action);
      }}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      onLostPointerCapture={letGo}
      onClick={({ detail }) => {
        // Keys and screen readers press without a pointer. Some still count as a click.
        const isFromPointer = detail > 0 && hasActed.current;
        hasActed.current = false;
        if (isFromPointer) return;
        play.press('click', action);
        play.release('click');
      }}
    >
      <Icon name={icon} />
      {children}
    </button>
  );
}

/** What the paw would catch and what that costs, or why it cannot. */
function pounceLabel({ quarry, jumpLock }: Seen, cost: number): string {
  const action = text('action.act');
  if (jumpLock) return `${action}: ${text(`note.${jumpLock}`, { cost })}`;
  return quarry ? `${action}: ${text('touch.pounce', { thing: thingName(quarry), cost })}` : action;
}

export const TouchControls = memo(function TouchControls({
  play,
  view,
}: {
  play: Play;
  view: Seen;
}) {
  return (
    <div className="touch" role="group" aria-label={text('touch.controls')}>
      <Stick play={play} />
      <div className="cluster">
        <TouchButton
          play={play}
          action="scent"
          icon="nose"
          label={text('action.scent')}
          on={view.scent === 'on'}
          isLocked={view.scent === 'rest'}
        />
        <TouchButton
          play={play}
          action="sprint"
          icon="sprint"
          label={text('action.sprint')}
          on={view.sprint}
        />
        <TouchButton
          play={play}
          action="sneak"
          icon="sneak"
          label={text('action.sneak')}
          on={view.sneak}
        />
        <TouchButton
          play={play}
          action="cycle"
          icon="cycle"
          label={text('touch.cycle')}
          disabled={view.targets < 2}
        />
        <TouchButton
          play={play}
          action="act"
          icon="act"
          label={pounceLabel(view, play.limits.jumpCost)}
          isLit={view.quarry !== undefined && !view.jumpLock}
          isLocked={view.jumpLock !== undefined}
        >
          {view.quarry && (
            <span className="cost" aria-hidden="true">
              {play.limits.jumpCost}
            </span>
          )}
        </TouchButton>
        <TouchButton
          play={play}
          action="interact"
          icon="interact"
          label={text('touch.act')}
          aim={view.target}
          isLit={view.target !== undefined}
          disabled={!view.target}
        />
      </div>
    </div>
  );
}, sameFor(SEEN));
