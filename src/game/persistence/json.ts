export type Json = null | boolean | number | string | Json[] | JsonObject;
export interface JsonObject {
  [key: string]: Json;
}

const MAX_DEPTH = 32;
const LONE_SURROGATE = /\p{Surrogate}/u;

function quote(text: string): string {
  if (LONE_SURROGATE.test(text)) throw new SyntaxError('Lone surrogate');
  return JSON.stringify(text);
}

/** RFC 8785: keys by UTF-16 code unit, ECMAScript numbers, no white space. */
export function canonicalize(value: unknown, depth = 0): string {
  if (depth > MAX_DEPTH) throw new SyntaxError('Nested too deeply');
  if (value === null || typeof value === 'boolean') return String(value);
  if (typeof value === 'string') return quote(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new SyntaxError('Number is not finite');
    return JSON.stringify(value);
  }
  if (typeof value !== 'object') throw new SyntaxError(`Cannot store ${typeof value}`);
  if (Array.isArray(value)) {
    return `[${value.map((entry) => canonicalize(entry, depth + 1)).join()}]`;
  }
  const record = value as Record<string, unknown>;
  const fields = Object.keys(record)
    .sort()
    .map((key) => `${quote(key)}:${canonicalize(record[key], depth + 1)}`);
  return `{${fields.join()}}`;
}

/**
 * Parses files from outside. Unlike `JSON.parse` it rejects repeated keys, lone
 * surrogates, unsafe integers, overflowing numbers and deep nesting.
 */
export function parseStrict(source: string): Json {
  let at = 0;

  const fail = (message: string): never => {
    throw new SyntaxError(`${message} at ${at}`);
  };
  const match = (pattern: RegExp): string | undefined => {
    pattern.lastIndex = at;
    const found = pattern.exec(source)?.[0];
    at += found?.length ?? 0;
    return found;
  };
  /** Skips white space, then takes the character if it is next. */
  const take = (character: string): boolean => {
    match(/[ \t\n\r]*/y);
    if (source[at] !== character) return false;
    at += 1;
    return true;
  };

  const readString = (): string => {
    match(/[ \t\n\r]*/y);
    // Control characters stay in the match, so JSON.parse can reject them.
    const token = match(/"(?:[^"\\]|\\[^])*"/y) ?? fail('Expected text');
    const text = JSON.parse(token) as string;
    if (LONE_SURROGATE.test(text)) fail('Lone surrogate');
    return text;
  };
  const readNumber = (): number => {
    const token = match(/-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y) ?? fail('Unexpected token');
    const value = Number(token);
    if (!Number.isFinite(value)) fail('Number is not finite');
    if (Number.isInteger(value) && !Number.isSafeInteger(value)) fail('Unsafe integer');
    return value;
  };
  const readArray = (depth: number): Json[] => {
    const list: Json[] = [];
    if (take(']')) return list;
    do list.push(readValue(depth + 1));
    while (take(','));
    if (!take(']')) fail('Expected ]');
    return list;
  };
  const readObject = (depth: number): JsonObject => {
    const record: JsonObject = {};
    if (take('}')) return record;
    do {
      const key = readString();
      if (key === '__proto__') fail('Forbidden key');
      if (Object.hasOwn(record, key)) fail('Repeated key');
      if (!take(':')) fail('Expected :');
      record[key] = readValue(depth + 1);
    } while (take(','));
    if (!take('}')) fail('Expected }');
    return record;
  };
  const readValue = (depth: number): Json => {
    if (depth > MAX_DEPTH) fail('Nested too deeply');
    if (take('{')) return readObject(depth);
    if (take('[')) return readArray(depth);
    if (source[at] === '"') return readString();
    const word = match(/true|false|null/y);
    if (word) return JSON.parse(word) as boolean | null;
    return readNumber();
  };

  const value = readValue(0);
  match(/[ \t\n\r]*/y);
  if (at < source.length) fail('Unexpected text');
  return value;
}
