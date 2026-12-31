import type { Bindings } from '../../ui/bindings.ts';
import { actionOf } from '../../ui/bindings.ts';
import { TOGGLED } from '../../ui/game/port.ts';
import type { RunningPlay } from '../play.ts';

/** Tab moves the focus unless the world itself has it. */
const isWorldFocused = () =>
  document.activeElement === document.body || document.activeElement?.tagName === 'MAIN';
/** A question lies on top of a panel. Only its own buttons and Escape answer it. */
const isAsking = () => document.querySelector('dialog[open]:not(.panel)') !== null;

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
      if (document.querySelector('dialog[open]')) return;
      // The same press would also close the pause menu, which comes back at once.
      event.preventDefault();
      if (!event.repeat) play.close(panel);
      return;
    }
    const action = actionOf(bindings(), event.code);
    if (!action || away) return;
    // The key that has opened a panel closes it again. All others belong to its buttons.
    if (panel && (action !== panel || !TOGGLED.includes(panel) || isAsking())) return;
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
  let isTouch = false;
  window.addEventListener(
    'pointerdown',
    ({ pointerType, target }) => {
      isTouch = pointerType === 'touch';
      // The touch controls need room. They must not push a button away from the finger.
      const isOnButton = target instanceof Element && target.closest('button') !== null;
      if (isTouch && !isOnButton) play.setTouch(true);
    },
    { signal, capture: true, passive: true },
  );
  window.addEventListener(
    'click',
    () => {
      if (isTouch) play.setTouch(true);
    },
    { signal },
  );
  window.addEventListener(
    'contextmenu',
    (event) => {
      // The browser's menu would swallow the release of every held key.
      const { panel, away } = play.view();
      if (!panel && !away && !play.vitals().dead) event.preventDefault();
    },
    { signal },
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
