import type { ReactNode } from 'react';
import { useEffect, useId, useRef } from 'react';
import { text } from '../game/content/de.ts';

/** Heading, scrolling content and a footer that stays reachable. */
export function Screen({
  title,
  children,
  footer,
  className = '',
}: {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    content.current?.scrollTo(0, 0);
    // Arrow keys in the creator tabs change the title too and keep their focus.
    if (document.activeElement?.role !== 'tab') heading.current?.focus();
  }, [title]);
  return (
    <main className={`screen ${className}`}>
      <div className="content" ref={content}>
        <h1 ref={heading} tabIndex={-1}>
          {title}
        </h1>
        {children}
      </div>
      {footer && <footer className="actions">{footer}</footer>}
    </main>
  );
}

export interface Choice<T extends string | number> {
  value: T;
  label: string;
  disabled?: boolean;
  picture?: ReactNode;
  hint?: string;
}

/** Native radios, so arrow keys, touch and screen readers work alike. */
export function Choices<T extends string | number>({
  legend,
  choices,
  value,
  onChange,
  disabled = false,
  kind = 'plain',
  note,
}: {
  legend: string;
  choices: readonly Choice<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  kind?: 'plain' | 'swatch' | 'tile' | 'card';
  note?: string | undefined;
}) {
  const id = useId();
  return (
    <fieldset
      className="choices"
      disabled={disabled}
      aria-describedby={note ? `${id}note` : undefined}
    >
      <legend>{legend}</legend>
      {note && (
        <p id={`${id}note`} className="note">
          {note}
        </p>
      )}
      <div className={`options ${kind}`}>
        {choices.map((choice) => (
          <label key={choice.value} className="option">
            <input
              type="radio"
              name={id}
              checked={choice.value === value}
              disabled={choice.disabled}
              aria-describedby={choice.hint ? `${id}${choice.value}` : undefined}
              aria-label={choice.label}
              onChange={() => {
                onChange(choice.value);
              }}
            />
            {choice.picture}
            <span className="label">{choice.label}</span>
            <span className="tick" aria-hidden="true">
              ✓
            </span>
            {choice.hint && (
              <span id={`${id}${choice.value}`} className="hint">
                {choice.hint}
              </span>
            )}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <label className="option toggle">
      <input
        type="checkbox"
        checked={checked}
        aria-label={label}
        aria-describedby={hint ? id : undefined}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
      <span className="label">{label}</span>
      <span className="tick" aria-hidden="true">
        ✓
      </span>
      {hint && (
        <span id={id} className="hint">
          {hint}
        </span>
      )}
    </label>
  );
}

/** A second click of a double click never confirms. Panels wait as long, see base.css. */
export const SETTLE_MS = 400;
/** Last press, to open a dialog away from it. */
let pressedAtY = 0;
if (typeof window !== 'undefined') {
  window.addEventListener(
    'pointerdown',
    (event) => {
      pressedAtY = event.clientY;
    },
    { capture: true, passive: true },
  );
}

export function Confirm({
  title,
  children,
  confirm,
  cancel = text('common.cancel'),
  onConfirm,
  onCancel,
}: {
  title: string;
  children: ReactNode;
  confirm: string;
  cancel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const openedAt = useRef(0);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    if (!dialog) return;
    dialog.dataset['side'] = pressedAtY > window.innerHeight / 2 ? 'top' : 'bottom';
    dialog.showModal();
    openedAt.current = performance.now();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}title`}
      aria-describedby={`${id}text`}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id={`${id}title`}>{title}</h2>
      <div id={`${id}text`}>{children}</div>
      <div className="actions">
        <button type="button" autoFocus onClick={onCancel}>
          {cancel}
        </button>
        <button
          type="button"
          className="danger"
          onClick={(event) => {
            if (event.timeStamp - openedAt.current >= SETTLE_MS) onConfirm();
          }}
        >
          {confirm}
        </button>
      </div>
    </dialog>
  );
}
