import { useSyncExternalStore } from 'react';

/** Hash routes work on every Pages path. Names are part of links, never translated. */
export const ROUTES = [
  'menu',
  'slots',
  'settings',
  'credits',
  'new/slot',
  'new/cat',
  'new/fur',
  'new/face',
  'new/body',
  'new/name',
  'new/difficulty',
  'new/review',
  'game',
] as const;
export type Route = (typeof ROUTES)[number];

export function parseRoute(hash: string): Route {
  const name = hash.replace(/^#\/?/, '');
  return ROUTES.find((route) => route === name) ?? 'menu';
}
const hashOf = (route: Route) => (route === 'menu' ? '#/' : `#/${route}`);

export function go(route: Route): void {
  window.location.hash = hashOf(route);
}
/** Without a new entry in the browser history. */
export function swap(route: Route): void {
  window.location.replace(hashOf(route));
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => {
    window.removeEventListener('hashchange', onChange);
  };
}
export const useRoute = () => useSyncExternalStore(subscribe, () => parseRoute(location.hash));
