import type { PointerEvent } from 'react';
import { useRef, useState } from 'react';
import { text } from '../../game/content/de.ts';
import type { Action } from '../bindings.ts';
import type { IconName } from './icons.tsx';
import { Icon } from './icons.tsx';
import type { Play, PlayView } from './port.ts';

const sourceOf = ({ pointerId }: PointerEvent) => `pointer-${String(pointerId)}`;
const CENTRE = { x: 0, y: 0 };

/** Where the finger is on the stick. The rim has length 1. */
const vectorOf = ({ currentTarget, clientX, clientY }: PointerEvent) => {
  const box = currentTarget.getBoundingClientRect();
  const radius = box.width / 2;
  const x = (clientX - box.left) / radius - 1;
  const y = (clientY - box.top) / radius - 1;
  const length = Math.max(1, Math.hypot(x, y));
  return { x: x / length, y: y / length };
};

function Stick({ play }: { play: Play }) {
  const [knob, setKnob] = useState(CENTRE);
  const finger = useRef<number>(undefined);
  const forget = () => {
    finger.current = undefined;
    setKnob(CENTRE);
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
        setKnob(vector);
      }}
      onPointerMove={(event) => {
        if (finger.current !== event.pointerId) return;
        const vector = vectorOf(event);
        if (play.steer(sourceOf(event), vector)) setKnob(vector);
        // Turning the device takes the stick away from the finger.
        else forget();
      }}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      onLostPointerCapture={letGo}
    >
      <span
        className="knob"
        style={{ transform: `translate(${String(knob.x * 32)}px, ${String(knob.y * 32)}px)` }}
      />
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
  disabled = false,
}: {
  play: Play;
  action: Action;
  icon: IconName;
  label: string;
  on?: boolean;
  /** What it would act on now. A double tap acts on nothing else. */
  aim?: string | undefined;
  disabled?: boolean;
}) {
  const hasActed = useRef(false);
  const letGo = (event: PointerEvent) => {
    play.release(sourceOf(event));
  };
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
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
    </button>
  );
}

export function TouchControls({ play, view }: { play: Play; view: PlayView }) {
  return (
    <div className="touch" role="group" aria-label={text('touch.controls')}>
      <Stick play={play} />
      <div className="cluster">
        <TouchButton
          play={play}
          action="cycle"
          icon="cycle"
          label={text('touch.cycle')}
          disabled={view.targets < 2}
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
          action="interact"
          icon="act"
          label={text('touch.act')}
          aim={view.target}
          disabled={!view.target}
        />
      </div>
    </div>
  );
}
