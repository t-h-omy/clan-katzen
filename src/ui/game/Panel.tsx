import type { ReactNode } from 'react';
import { useEffect, useId, useRef } from 'react';

/**
 * Native modal dialog, so the focus stays inside and Escape closes it. It starts
 * on the control marked `data-first-focus`. Otherwise the browser takes the first
 * control, or the content itself while that scrolls. A night tone darkens the
 * world slowly unless motion is reduced.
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
  tone?: 'night';
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    if (!dialog) return;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-first-focus]')?.focus();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={['panel', wide && 'wide', tone].filter(Boolean).join(' ')}
      aria-labelledby={id}
      aria-describedby={describedBy}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
      // Browsers may close it without asking.
      onClose={(event) => {
        if (event.target === event.currentTarget && !event.currentTarget.open) onClose();
      }}
    >
      <h2 id={id}>{title}</h2>
      {children && <div className="panel-content">{children}</div>}
      <div className="actions">{footer}</div>
    </dialog>
  );
}
