import type { Position, Vec2 } from './state.ts';
import { ZONE_IDS } from './state.ts';

export type Report = (path: string, message: string) => void;
/** Tests one value of a saved game and reports what does not fit. */
export interface Check<T> {
  (value: unknown, path: string, report: Report): void;
  /** Never set. Ties the check to the type it covers. */
  readonly covers?: T;
}
type OptionalKeys<T> = {
  [K in keyof T]-?: undefined extends T[K] ? K : Partial<Pick<T, K>> extends Pick<T, K> ? K : never;
}[keyof T];

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function object<T extends object>(
  fields: { [K in keyof T]-?: Check<T[K]> },
  ...optional: OptionalKeys<T>[]
): Check<T> {
  const checks = Object.entries<Check<unknown>>(fields);
  return (value, path, report) => {
    if (!isRecord(value)) {
      report(path, 'expected an object');
      return;
    }
    for (const key of Object.keys(value)) {
      if (!Object.hasOwn(fields, key)) report(`${path}.${key}`, 'unknown field');
    }
    for (const [key, check] of checks) {
      if (Object.hasOwn(value, key)) check(value[key], `${path}.${key}`, report);
      else if (!(optional as string[]).includes(key)) report(`${path}.${key}`, 'missing');
    }
  };
}

export function record<T>(check: Check<T>): Check<Record<string, T>> {
  return (value, path, report) => {
    if (!isRecord(value)) {
      report(path, 'expected an object');
      return;
    }
    for (const [key, entry] of Object.entries(value)) {
      if (key === '' || key === '__proto__') report(path, 'forbidden key');
      check(entry, `${path}.${key}`, report);
    }
  };
}

export function keyed<K extends string, T>(
  keys: readonly K[],
  check: Check<T>,
): Check<Record<K, T>> {
  const fields = Object.fromEntries(keys.map((key) => [key, check])) as Record<K, Check<T>>;
  return object(fields as never);
}

export function list<T>(check: Check<T>, max: number): Check<T[]> {
  return (value, path, report) => {
    if (!Array.isArray(value)) {
      report(path, 'expected a list');
      return;
    }
    if (value.length > max) report(path, `more than ${max} entries`);
    value.forEach((entry, index) => {
      check(entry, `${path}.${index}`, report);
    });
  };
}

export function oneOf<T extends string>(values: readonly T[]): Check<T> {
  return (value, path, report) => {
    if (!(values as readonly unknown[]).includes(value)) report(path, 'unknown value');
  };
}

export function number(min: number, max: number): Check<number> {
  return (value, path, report) => {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
      report(path, `expected a number from ${min} to ${max}`);
    }
  };
}

export function integer(min: number, max: number = Number.MAX_SAFE_INTEGER): Check<number> {
  return (value, path, report) => {
    if (!Number.isSafeInteger(value) || (value as number) < min || (value as number) > max) {
      report(path, `expected an integer from ${min} to ${max}`);
    }
  };
}

export const flag: Check<boolean> = (value, path, report) => {
  if (typeof value !== 'boolean') report(path, 'expected true or false');
};
export const text: Check<string> = (value, path, report) => {
  if (typeof value !== 'string' || value.length === 0 || value.length > 200) {
    report(path, 'expected text of 1 to 200 characters');
  }
};
export const literal =
  <T extends string | number | boolean>(expected: T): Check<T> =>
  (value, path, report) => {
    if (value !== expected) report(path, `expected ${String(expected)}`);
  };

/** A moment on the calendar. */
export const tick = integer(0);
/** A direction of at most unit length. */
export const vector = object<Vec2>({ x: number(-1, 1), y: number(-1, 1) });
/** Tiles on the largest map. */
export const point = object<Vec2>({ x: number(0, 96), y: number(0, 64) });
export const position = object<Position>({
  x: number(0, 96),
  y: number(0, 64),
  zone: oneOf(ZONE_IDS),
});
