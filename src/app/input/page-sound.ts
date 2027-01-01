import type { SoundPlayer } from '../../game/core/sound.ts';

/**
 * Connects the presses and the focus of the page with its sound. Returns the way to
 * disconnect.
 */
export function connectSound(sound: SoundPlayer): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  const early = { signal, capture: true, passive: true };
  const wake = () => {
    // Whoever presses is there, whatever the window has told before.
    sound.setAway(false);
    sound.wake();
  };
  window.addEventListener(
    'pointerdown',
    // For a browser a finger has only pressed once it has left the screen.
    ({ pointerType }) => {
      if (pointerType !== 'touch') wake();
    },
    early,
  );
  window.addEventListener('pointerup', wake, early);
  window.addEventListener('keydown', wake, early);
  // After all others, because a press that counts nowhere makes no sound either.
  window.addEventListener(
    'click',
    ({ target }) => {
      wake();
      const button = target instanceof Element ? target.closest('button, label, summary, a') : null;
      // The buttons that steer are heard by what the cat does, a slider by the new loudness.
      if (!button || button.closest('.touch, .slider')) return;
      sound.play(button.getAttribute('aria-disabled') === 'true' ? 'refused' : 'press');
    },
    { signal },
  );

  const setAway = (isAway: boolean) => () => {
    sound.setAway(isAway);
  };
  window.addEventListener('blur', setAway(true), { signal });
  window.addEventListener('focus', setAway(false), { signal });
  document.addEventListener(
    'visibilitychange',
    () => {
      // It can be in sight again while the player still works in another window.
      sound.setAway(document.hidden || !document.hasFocus());
    },
    { signal },
  );
  if (document.hidden) sound.setAway(true);
  return () => {
    controller.abort();
  };
}
