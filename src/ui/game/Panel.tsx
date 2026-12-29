import type { ReactNode } from 'react';
import { useEffect, useId, useRef } from 'react';

/** Native modal dialog, so the focus stays inside and Escape closes it. */
export function Panel({
  title,
  children,
  footer,
  wide = false,
  onClose,
}: {
  title: string;
  children?: ReactNode;
  footer: ReactNode;
  wide?: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    if (!dialog) return;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? 'panel wide' : 'panel'}
      aria-labelledby={id}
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
