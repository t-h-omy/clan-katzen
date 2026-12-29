/** Turns BASE_PATH into the single `/segment/` form used by build, preview and tests. */
export function normalizeBase(value: string | undefined): string {
  const segments = (value ?? '').split('/').filter(Boolean);
  if (segments.some((segment) => !/^[A-Za-z0-9._-]+$/.test(segment) || /^\.+$/.test(segment))) {
    throw new Error(`BASE_PATH is not a plain path: ${value}`);
  }
  return segments.length === 0 ? '/' : `/${segments.join('/')}/`;
}
