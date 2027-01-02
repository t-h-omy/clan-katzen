import type { Bindings } from '../../ui/bindings.ts';
import { actionOf } from '../../ui/bindings.ts';
import { TOGGLED } from '../../ui/game/port.ts';
import { SETTLE_MS } from '../../ui/parts.tsx';
import type { RunningPlay } from '../play.ts';

/** Tab moves the focus and Space presses a button, unless the world itself has the focus. */
const isWorldFocused = () =>
  document.activeElement === document.body || document.activeElement?.tagName === 'MAIN';
/** Takes the focus back from a button that Tab has reached. */
const focusWorld = () => {
  document.querySelector<HTMLElement>('main.hud')?.focus({ preventScroll: true });
};
/** A question lies on top of a panel. Only its own buttons and Escape answer it. */
const isAsking = () => document.querySelector('dialog[open]:not(.panel)') !== null;

/** Connects keyboard and page events with the game. Returns the way to disconnect. */
export function listen(play: RunningPlay, bindings: () => Bindings): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  /** When a talk has last begun, turned its page or ended, whatever has done it. */
  let talkedAt = -Infinity;
  let { talk: shown } = play.view();
  const stop = play.subscribe(() => {
    const { talk } = play.view();
    if (talk === shown) return;
    shown = talk;
    talkedAt = performance.now();
  });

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
    const isTab = event.code === 'Tab';
    // In the middle of a hunt Tab never leads to a button, where the space bar would press it,
    // whichever key changes the target.
    const isRunning = play.isSteered();
    if (isTab && isRunning && !panel && isWorldFocused()) event.preventDefault();
    const action = actionOf(bindings(), event.code);
    if (!action || away) return;
    // The key that has opened a panel closes it again, and the one that has begun a talk turns
    // its pages. All others belong to the buttons.
    const isOwn = panel === 'talk' ? action === 'interact' : action === panel;
    if (panel && (!isOwn || !(panel === 'talk' || TOGGLED.includes(panel)) || isAsking())) return;
    if ((isTab || event.code === 'Space') && !isWorldFocused()) return;
    if (isTab && !isRunning && (event.shiftKey || (action === 'cycle' && targets < 2))) return;
    event.preventDefault();
    if (event.repeat) return;
    // Whoever plays on means the world again. Escape only comes and goes, and Shift may belong
    // to a Tab that is about to follow.
    const isForWorld = event.code !== 'Escape' && event.key !== 'Shift';
    if (!panel && isForWorld && !isWorldFocused()) focusWorld();
    // A quick second press was not meant for the page that has just come.
    if (action === 'interact' && event.timeStamp - talkedAt < SETTLE_MS) return;
    // Whoever plays with keys needs no touch controls, except those that a finger is on. Escape
    // only leads to the pause and out of panels, which tells nothing about how somebody plays.
    if (event.code !== 'Escape' && fingers.size === 0) play.setTouch(false);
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
  /** Those that are on the screen. */
  const fingers = new Set<number>();
  /** A pen changes nothing, because it is used along with either of them. */
  let pointer = '';
  const adapt = () => {
    if (pointer === 'touch' || pointer === 'mouse') play.setTouch(pointer === 'touch');
  };
  window.addEventListener(
    'pointerdown',
    ({ pointerId, pointerType, isPrimary, target }) => {
      pointer = pointerType;
      if (pointerType === 'touch') {
        // The first finger on the screen proves that no other one is left.
        if (isPrimary) fingers.clear();
        fingers.add(pointerId);
      }
      // The touch controls need room. They must not push a button away from the finger.
      const isOnButton = target instanceof Element && target.closest('button') !== null;
      if (!isOnButton) adapt();
    },
    { signal, capture: true, passive: true },
  );
  for (const type of ['pointerup', 'pointercancel'] as const) {
    window.addEventListener(type, ({ pointerId }) => fingers.delete(pointerId), {
      signal,
      capture: true,
    });
  }
  window.addEventListener('click', adapt, { signal });
  window.addEventListener(
    'contextmenu',
    (event) => {
      // The browser's menu would swallow the release of every held key.
      const { panel, away } = play.view();
      if (!panel && !away && !play.vitals().dead) event.preventDefault();
    },
    { signal },
  );

  // Only a save point keeps what has been played, so the browser asks before it is lost.
  window.addEventListener(
    'beforeunload',
    (event) => {
      if (play.hasUnsaved() && !play.vitals().dead) event.preventDefault();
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
    stop();
  };
}
