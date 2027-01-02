import type { CSSProperties, PointerEvent, ReactNode } from 'react';
import { memo, useRef, useState } from 'react';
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
const SEEN = [
  ...(['scent', 'sprint', 'sneak', 'targets', 'target', 'quarry', 'jumpLock'] as const),
  ...(['known', 'wanted'] as const),
] as const;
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

/** A hand that shows how to pull. `way` counts eighths of a turn from north, clockwise. */
function Hand({ way }: { way: number }) {
  const turn = (way / 4) * Math.PI;
  const to = { '--x': `${String(Math.round(Math.sin(turn) * SWING))}px` };
  const far = { '--y': `${String(Math.round(-Math.cos(turn) * SWING))}px` };
  return (
    <span className="hand" style={{ ...to, ...far } as CSSProperties}>
      <Icon name="hand" />
    </span>
  );
}

function Stick({ play, pull }: { play: Play; pull: number | undefined }) {
  const knob = useRef<HTMLSpanElement>(null);
  const finger = useRef<number>(undefined);
  const [isHeld, setHeld] = useState(false);
  /** The knob follows the finger by itself, because nothing else in the display does. */
  const show = (at: Vec2) => {
    if (knob.current) knob.current.style.transform = shiftTo(at);
  };
  const forget = () => {
    finger.current = undefined;
    setHeld(false);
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
        setHeld(true);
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
      {pull !== undefined && !isHeld && <Hand way={pull} />}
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
  isWanted = false,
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
  /** The lesson asks for it, by the name that stands beside it. */
  isWanted?: boolean;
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
      className={[action, isLit && 'lit', isWanted && 'wanted'].filter(Boolean).join(' ')}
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
      {/* What there is to do here already stands in the middle of the screen. */}
      {isWanted && action !== 'interact' && (
        <span className="name" aria-hidden="true">
          {text(`action.${action}`)}
        </span>
      )}
    </button>
  );
}

/** What the paw would catch and what that costs, or why it cannot. */
function pounceLabel({ quarry, jumpLock }: Seen, cost: number): string {
  const action = text('action.act');
  if (jumpLock) return `${action}: ${text(`note.${jumpLock}`, { cost })}`;
  if (!quarry) return action;
  const thing = thingName(quarry);
  return `${action}: ${quarry === 'ball' ? thing : text('touch.pounce', { thing, cost })}`;
}

export const TouchControls = memo(function TouchControls({
  play,
  view,
  pull,
}: {
  play: Play;
  view: Seen;
  /** Shows how to pull the stick in this direction, in eighths of a turn from north. */
  pull: number | undefined;
}) {
  const { known, wanted } = view;
  return (
    <div className="touch" role="group" aria-label={text('touch.controls')}>
      <Stick play={play} pull={pull} />
      {/* Each one comes with its lesson and keeps its place from then on. */}
      <div className="cluster">
        {known.includes('scent') && (
          <TouchButton
            play={play}
            action="scent"
            icon="nose"
            label={text('action.scent')}
            on={view.scent === 'on'}
            isLocked={view.scent === 'rest'}
            isWanted={wanted === 'scent'}
          />
        )}
        {known.includes('sprint') && (
          <TouchButton
            play={play}
            action="sprint"
            icon="sprint"
            label={text('action.sprint')}
            on={view.sprint}
          />
        )}
        {known.includes('sneak') && (
          <TouchButton
            play={play}
            action="sneak"
            icon="sneak"
            label={text('action.sneak')}
            on={view.sneak}
            isWanted={wanted === 'sneak'}
          />
        )}
        {known.includes('cycle') && (
          <TouchButton
            play={play}
            action="cycle"
            icon="cycle"
            label={text('touch.cycle')}
            disabled={view.targets < 2}
          />
        )}
        {known.includes('act') && (
          <TouchButton
            play={play}
            action="act"
            icon="act"
            label={pounceLabel(view, play.limits.jumpCost)}
            isLit={view.quarry !== undefined && !view.jumpLock}
            isLocked={view.jumpLock !== undefined}
            isWanted={wanted === 'act'}
          >
            {view.quarry && view.quarry !== 'ball' && (
              <span className="cost" aria-hidden="true">
                {play.limits.jumpCost}
              </span>
            )}
          </TouchButton>
        )}
        {/* Somebody who meets a cat on the way can talk to it before that has been taught. */}
        {(known.includes('interact') || view.target !== undefined) && (
          <TouchButton
            play={play}
            action="interact"
            icon="interact"
            label={text('touch.act')}
            aim={view.target}
            isLit={view.target !== undefined}
            isWanted={wanted === 'interact' && view.target !== undefined}
            disabled={!view.target}
          />
        )}
      </div>
    </div>
  );
}, sameFor(SEEN));
