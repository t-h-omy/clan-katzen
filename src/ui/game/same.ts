import type { PlayView } from './port.ts';

/**
 * For parts of the display that look only at these values of the game. They stay as they are
 * until one of them or something else that they are given changes.
 */
export const sameFor =
  <K extends keyof PlayView>(keys: readonly K[]) =>
  <P extends { view: Pick<PlayView, K> }>(was: P, now: P): boolean =>
    keys.every((key) => was.view[key] === now.view[key]) &&
    (Object.keys(now) as (keyof P)[]).every((name) => name === 'view' || was[name] === now[name]);
