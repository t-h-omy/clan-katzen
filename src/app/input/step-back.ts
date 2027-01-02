import type { RunningPlay } from '../play.ts';

/** What the way back of the browser or the phone does in a running game: the same as Escape. */
export function stepBack(play: RunningPlay): void {
  const top = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].at(-1);
  if (!top) play.back();
  // Each window knows itself whether it may be closed.
  else if (top.dispatchEvent(new Event('cancel', { cancelable: true }))) top.close();
}
