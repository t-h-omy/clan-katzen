import type { KeyboardEvent } from 'react';

const CONTROLS = 'a[href], button, input, select, textarea, summary, [tabindex]';
/** The part of a panel that scrolls. The arrow keys need the focus there. */
const CONTENT = '.panel-content';

/** Of several radio buttons only the chosen one is a stop. */
function isStop(control: HTMLElement): boolean {
  if (control.matches(CONTENT)) return control.scrollHeight > control.clientHeight;
  if (control.tabIndex < 0 || control.matches(':disabled')) return false;
  if (control.getClientRects().length === 0) return false;
  return !(control instanceof HTMLInputElement && control.type === 'radio') || control.checked;
}

/**
 * Keeps Tab in a modal window: after its last control comes the first again. Browsers go on to
 * their own buttons instead, and one that shows none returns to the control it has left, so that
 * no number of presses leads to the others. Text that scrolls is a stop in every browser.
 */
export function keepTab(event: KeyboardEvent<HTMLDialogElement>): void {
  const { currentTarget: dialog, target, shiftKey: isBack } = event;
  if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
  // A question on top of a panel keeps its own.
  if (!(target instanceof HTMLElement) || target.closest('dialog') !== dialog) return;
  const all = dialog.querySelectorAll<HTMLElement>(`${CONTENT}, ${CONTROLS}`);
  const stops = [...all].filter(isStop);
  const at = stops.indexOf(target);
  const isEnd = isBack ? at <= 0 : at === stops.length - 1;
  const next = isEnd ? stops.at(isBack ? -1 : 0) : stops[isBack ? at - 1 : at + 1];
  // Between the ends the browser finds the way itself.
  if (!next || (!isEnd && !next.matches(CONTENT))) return;
  event.preventDefault();
  next.focus();
}
