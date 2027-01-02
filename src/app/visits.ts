import type { Route } from './routes.ts';
import { hashOf, parseRoute } from './routes.ts';

/** So many presses of the browser's way back a running game takes in without any other press. */
const RESERVE = 3;

/** What the browser keeps with every entry of its history. */
interface Entry {
  /** How many entries of this page lie before it. */
  at: number;
  /** Changes with every way home. What is older leads nowhere any more. */
  era: number;
  /** The entries of a running game count up from 0. */
  spare?: number;
}

/** Knows what is going on behind the address. */
export interface Host {
  isPlaying: () => boolean;
  /** What the screen would show for this route right now. */
  resolve: (route: Route) => Route;
  /** Somebody has pressed the way back. True if that was all, as it always is in a game. */
  onBack: () => boolean;
}

/** The screens on their way through the history of the browser. */
export interface Visits {
  route: () => Route;
  subscribe: (listener: () => void) => () => void;
  go: (route: Route) => void;
  /** Without a new entry. */
  swap: (route: Route) => void;
  /** Back in the menu the next way back leaves the page, whatever has been shown before. */
  goHome: () => void;
  /** Follows the browser. Returns the way to stop. */
  watch: (host: Host) => () => void;
}

function readEntry(state: unknown): Entry | undefined {
  if (typeof state !== 'object' || state === null) return undefined;
  const { at, era, spare } = state as Partial<Record<keyof Entry, unknown>>;
  if (typeof at !== 'number' || typeof era !== 'number') return undefined;
  return typeof spare === 'number' ? { at, era, spare } : { at, era };
}

/**
 * Only its menu ends a game. The way back of the browser, which a phone also takes for a
 * finger that comes in from the edge, would otherwise lose it. That is why a running game keeps
 * entries of its own on top. Browsers pass over those that appear without a press, so they come
 * with the next press in the game, never as an answer to the way back itself.
 */
export function createVisits(page: Window): Visits {
  const { history, location } = page;
  const navigator: Partial<Pick<Navigator, 'userActivation'>> = page.navigator;
  const listeners = new Set<() => void>();
  let route = parseRoute(location.hash);
  let here = readEntry(history.state) ?? { at: 0, era: 0 };
  let { era } = here;
  history.replaceState(here, '');

  const show = (to: Route) => {
    if (to === route) return;
    route = to;
    for (const listener of [...listeners]) listener();
  };
  const push = (to: Route, spare?: number) => {
    here = { at: here.at + 1, era, ...(spare !== undefined && { spare }) };
    history.pushState(here, '', hashOf(to));
  };
  const swap = (to: Route) => {
    const { at, spare } = here;
    here = { at, era, ...(to === 'game' && spare !== undefined && { spare }) };
    history.replaceState(here, '', hashOf(to));
    show(to);
  };

  return {
    route: () => route,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    go(to) {
      push(to, to === 'game' ? 0 : undefined);
      show(to);
    },
    swap,
    goHome() {
      era += 1;
      swap('menu');
    },
    watch({ isPlaying, resolve, onBack }) {
      const controller = new AbortController();
      const { signal } = controller;
      const look = () => {
        const last = here;
        const found = readEntry(history.state);
        if (found) here = found;
        else {
          // An address that somebody has typed comes on top, like any other step.
          here = { at: last.at + 1, era };
          history.replaceState(here, '');
        }
        if (here.at === last.at) return;
        const isBack = here.at < last.at;
        if ((isBack && onBack()) || isPlaying()) return;
        const to = parseRoute(location.hash);
        // Whoever goes back wants to see something else.
        if (isBack && (here.era < era || resolve(to) === route)) {
          // If nothing lies before the first entry, the screen stays on it.
          if (here.at === 0) swap(route);
          history.back();
        } else show(to);
      };
      const refill = () => {
        if (!isPlaying() || navigator.userActivation?.isActive === false) return;
        for (let spare = (here.spare ?? -1) + 1; spare <= RESERVE; spare += 1) push('game', spare);
      };
      page.addEventListener('popstate', look, { signal });
      page.addEventListener('hashchange', look, { signal });
      page.addEventListener('pointerup', refill, { signal, capture: true, passive: true });
      page.addEventListener('keydown', refill, { signal, capture: true });
      return () => {
        controller.abort();
      };
    },
  };
}
