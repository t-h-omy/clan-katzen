import type { Bindings } from '../../ui/bindings.ts';
import { actionOf } from '../../ui/bindings.ts';
import type { RunningPlay } from '../play.ts';

/** Tab moves the focus unless the world itself has it. */
const isWorldFocused = () =>
  document.activeElement === document.body || document.activeElement?.tagName === 'MAIN';

/** Connects keyboard and page events with the game. Returns the way to disconnect. */
export function listen(play: RunningPlay, bindings: () => Bindings): () => void {
  const controller = new AbortController();
  const { signal } = controller;

  const onKeyDown = (event: KeyboardEvent) => {
    // The release of a key is not reported while Meta is held.
    if (event.key === 'Meta') play.dropInput();
    if (event.ctrlKey || event.altKey || event.metaKey || event.defaultPrevented) return;
    // A held key must not close the menu it has just opened.
    if (event.code === 'Escape' && event.repeat) event.preventDefault();
    const { panel, away, targets } = play.view();
    // Nothing is left to steer. The keys belong to the buttons that lead back.
    if (play.vitals().dead) return;
    // Dialogs close themselves. Only the settings are a whole screen.
    if (event.code === 'Escape' && panel === 'settings') {
      if (!event.repeat && !document.querySelector('dialog[open]')) play.close(panel);
      return;
    }
    const action = actionOf(bindings(), event.code);
    if (!action || away || (panel && action !== 'map')) return;
    if (
      event.code === 'Tab' &&
      (event.shiftKey || !isWorldFocused() || (action === 'cycle' && targets < 2))
    )
      return;
    event.preventDefault();
    if (event.repeat) return;
    play.press(event.code, action);
  };
  window.addEventListener('keydown', onKeyDown, { signal });
  window.addEventListener(
    'keyup',
    ({ code }) => {
      play.release(code);
    },
    { signal },
  );
  window.addEventListener(
    'pointerdown',
    ({ pointerType }) => {
      if (pointerType === 'touch') play.setTouch(true);
    },
    { signal, capture: true, passive: true },
  );

  window.addEventListener('blur', play.leave, { signal });
  window.addEventListener('focus', play.comeBack, { signal });
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) play.leave();
      else play.comeBack();
    },
    { signal },
  );
  matchMedia('(orientation: portrait)').addEventListener('change', play.dropInput, { signal });
  if (document.hidden) play.leave();
  return () => {
    controller.abort();
  };
}
