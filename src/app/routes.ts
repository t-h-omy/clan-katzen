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
export const hashOf = (route: Route) => (route === 'menu' ? '#/' : `#/${route}`);
