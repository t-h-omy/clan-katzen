import type { PointerEvent } from 'react';
import { useRef, useState } from 'react';
import { text } from '../../game/content/de.ts';
import type { Action } from '../bindings.ts';
import type { IconName } from './icons.tsx';
import { Icon } from './icons.tsx';
import type { Play, PlayView } from './port.ts';

const sourceOf = ({ pointerId }: PointerEvent) => `pointer-${String(pointerId)}`;

function Stick({ play }: { play: Play }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const finger = useRef<number>(undefined);
  const steer = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const radius = box.width / 2;
    const x = (event.clientX - box.left) / radius - 1;
    const y = (event.clientY - box.top) / radius - 1;
    const length = Math.max(1, Math.hypot(x, y));
    const vector = { x: x / length, y: y / length };
    setKnob(vector);
    play.steer(sourceOf(event), vector);
  };
  const letGo = (event: PointerEvent) => {
    if (finger.current !== event.pointerId) return;
    finger.current = undefined;
    setKnob({ x: 0, y: 0 });
    play.release(sourceOf(event));
  };
  return (
    <div
      className="stick"
      role="img"
      aria-label={text('touch.stick')}
      onPointerDown={(event) => {
        if (finger.current !== undefined) return;
        finger.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        steer(event);
      }}
      onPointerMove={(event) => {
        if (finger.current === event.pointerId) steer(event);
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
  disabled = false,
}: {
  play: Play;
  action: Action;
  icon: IconName;
  label: string;
  on?: boolean;
  disabled?: boolean;
}) {
  const letGo = (event: PointerEvent) => {
    play.release(sourceOf(event));
  };
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      disabled={disabled}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        play.press(sourceOf(event), action);
      }}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      onLostPointerCapture={letGo}
      onClick={({ detail }) => {
        // Keyboard and screen reader press without a pointer.
        if (detail > 0) return;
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
    <div
      className="touch"
      role="group"
      aria-label={text('touch.controls')}
      onContextMenu={(event) => {
        event.preventDefault();
      }}
    >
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
          disabled={!view.target}
        />
      </div>
    </div>
  );
}
