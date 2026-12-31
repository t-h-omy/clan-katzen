import type { ReactNode, SyntheticEvent } from 'react';
import { useId, useLayoutEffect, useRef } from 'react';

const firstOf = (dialog: HTMLDialogElement) =>
  dialog.querySelector<HTMLElement>('[data-first-focus]');
/** Returns the moment of opening. */
function show(dialog: HTMLDialogElement): number {
  dialog.showModal();
  firstOf(dialog)?.focus();
  return performance.now();
}
/** An action can remove or disable the button that has just been pressed. */
const isFocusLost = () =>
  document.activeElement === document.body || document.activeElement?.matches(':disabled');

/**
 * Native modal dialog, so the focus stays inside and Escape closes it. Without
 * `onClose` only its own buttons lead out. It starts on the control marked
 * `data-first-focus`. Otherwise the browser takes the first control, or the
 * content itself while that scrolls. It returns there if the focused control is
 * gone. A tone darkens the world slowly unless motion is reduced.
 */
export function Panel({
  title,
  describedBy,
  children,
  footer,
  wide = false,
  tone,
  onClose,
}: {
  title: string;
  /** Element whose text belongs to the title when read aloud. */
  describedBy?: string;
  children?: ReactNode;
  footer: ReactNode;
  wide?: boolean;
  tone?: 'night' | 'death';
  onClose?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const openedAt = useRef(0);
  const id = useId();
  // Before the effects of the content, which may need its size. The map does.
  useLayoutEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    if (!dialog) return;
    openedAt.current = show(dialog);
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);
  useLayoutEffect(() => {
    // While a question lies on top, nothing below it can take the focus.
    if (ref.current?.open && isFocusLost()) firstOf(ref.current)?.focus({ preventScroll: true });
  });
  /** The styles know how long. The clock ends it, even if an animation stands still. */
  const isSettling = ({ currentTarget, timeStamp }: SyntheticEvent<HTMLDialogElement>) => {
    const settleMs = getComputedStyle(currentTarget).getPropertyValue('--settle-ms');
    return timeStamp - openedAt.current < Number(settleMs);
  };
  return (
    <dialog
      ref={ref}
      className={['panel', wide && 'wide', tone].filter(Boolean).join(' ')}
      aria-labelledby={id}
      aria-describedby={describedBy}
      closedby={onClose ? undefined : 'none'}
      // A held key or a quick second press belongs to what came before, not to these
      // buttons. The space bar presses on release, so it is stopped on its way down.
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        if (!(event.target instanceof HTMLButtonElement)) return;
        if (event.repeat || isSettling(event)) event.preventDefault();
      }}
      onClickCapture={(event) => {
        if (isSettling(event)) event.stopPropagation();
      }}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose?.();
      }}
      // Browsers may close it without asking.
      onClose={(event) => {
        if (event.target !== event.currentTarget || event.currentTarget.open) return;
        if (onClose) onClose();
        else openedAt.current = show(event.currentTarget);
      }}
    >
      <h2 id={id}>{title}</h2>
      {children && <div className="panel-content">{children}</div>}
      <div className="actions">{footer}</div>
    </dialog>
  );
}
