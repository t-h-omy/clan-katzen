import type { ReactNode, SyntheticEvent } from 'react';
import { useId, useLayoutEffect, useRef } from 'react';
import { keepTab } from '../keep-tab.ts';
import { useMore } from '../more.ts';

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
 * Native modal dialog, so the focus stays inside, Tab goes round, and Escape closes it. Without
 * `onClose` only its own buttons lead out. It starts on the control marked
 * `data-first-focus`. Otherwise the browser takes the first control, or the
 * content itself while that scrolls. It returns there if the focused control is
 * gone. A tone darkens the world slowly unless motion is reduced, and the words of the night
 * and of death come after that. Only a talk lies at the bottom and leaves the world in sight.
 * A press beside its buttons keeps the focus on them. One that comes unasked takes longer to
 * answer, because more presses may be on their way. Nothing closes it before it can be read.
 */
export function Panel({
  title,
  picture,
  subtitle,
  describedBy,
  children,
  extra,
  footer,
  wide = false,
  unasked = false,
  tone,
  page,
  onRoom,
  onClose,
}: {
  title: string;
  /** Stands beside the title. */
  picture?: ReactNode;
  subtitle?: ReactNode;
  /** Element whose text belongs to the title when read aloud. */
  describedBy?: string;
  children?: ReactNode;
  /** Stays in sight below the content, or beside the title where the screen is low. */
  extra?: ReactNode;
  footer: ReactNode;
  wide?: boolean;
  unasked?: boolean;
  tone?: 'night' | 'death' | 'talk';
  /** With another page new buttons have come, and a quick press was not meant for them. */
  page?: number;
  /** Learns which share of the screen lies above the panel. */
  onRoom?: (share: number) => void;
  onClose?: (() => void) | undefined;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const openedAt = useRef(0);
  const id = useId();
  useMore(content);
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
    openedAt.current = performance.now();
  }, [page]);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog || !onRoom) return;
    const measure = () => {
      onRoom(dialog.getBoundingClientRect().top / window.innerHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(dialog);
    return () => {
      observer.disconnect();
    };
  }, [onRoom]);
  useLayoutEffect(() => {
    // While a question lies on top, nothing below it can take the focus.
    if (ref.current?.open && isFocusLost()) firstOf(ref.current)?.focus({ preventScroll: true });
  });
  /** The styles know how long. The clock ends it, even if an animation stands still. */
  const isSettling = ({ currentTarget, timeStamp }: SyntheticEvent<HTMLDialogElement>) => {
    const settleMs = getComputedStyle(currentTarget).getPropertyValue('--settle-ms');
    return timeStamp - openedAt.current < Number(settleMs);
  };
  /** The player has opened every other one and may leave it at once. */
  const isUnread = (event: SyntheticEvent<HTMLDialogElement>) =>
    (unasked || tone === 'night') && isSettling(event);
  return (
    <dialog
      ref={ref}
      className={['panel', wide && 'wide', unasked && 'unasked', tone].filter(Boolean).join(' ')}
      aria-labelledby={id}
      aria-describedby={describedBy}
      closedby={onClose ? undefined : 'none'}
      onFocus={({ target, currentTarget }) => {
        if (tone === 'talk' && target === currentTarget) {
          firstOf(currentTarget)?.focus({ preventScroll: true });
        }
      }}
      // A held key or a quick second press belongs to what came before, not to these
      // buttons. The space bar presses on release, so it is stopped on its way down.
      onKeyDown={(event) => {
        keepTab(event);
        if (event.key === 'Escape' && isUnread(event)) event.preventDefault();
        if (event.key !== 'Enter' && event.key !== ' ') return;
        if (!(event.target instanceof HTMLButtonElement)) return;
        if (event.repeat || isSettling(event)) event.preventDefault();
      }}
      // Without its effect a click must not leave a tick behind either.
      onClickCapture={(event) => {
        if (!isSettling(event)) return;
        event.preventDefault();
        event.stopPropagation();
      }}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        if (!isUnread(event)) onClose?.();
      }}
      // Browsers may close it without asking.
      onClose={(event) => {
        if (event.target !== event.currentTarget || event.currentTarget.open) return;
        if (onClose && !isUnread(event)) onClose();
        else openedAt.current = show(event.currentTarget);
      }}
    >
      <div className="panel-title">
        {picture}
        <div>
          <h2 id={id}>{title}</h2>
          {subtitle}
        </div>
      </div>
      {children && (
        <div className="panel-content" ref={content}>
          {children}
        </div>
      )}
      {extra}
      <div className="actions">{footer}</div>
    </dialog>
  );
}
