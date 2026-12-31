export type Id = string;

export interface IdSource {
  nextId: number;
}

function take(source: IdSource): number {
  const id = source.nextId;
  if (!Number.isSafeInteger(id) || id < 1) throw new RangeError('Invalid ID counter');
  source.nextId = id + 1;
  return id;
}

export function allocateId(source: IdSource, kind: string): Id {
  return `${kind}/${take(source)}`;
}

/** Repeatable quests carry their definition and day. */
export function allocateQuestId(source: IdSource, defId: Id, day: number): Id {
  return `${defId}/${day}/${take(source)}`;
}

/** Counter part of an allocated ID, or undefined for definition IDs. */
export function idSequence(id: Id): number | undefined {
  const match = /\/([1-9]\d*)$/.exec(id);
  return match ? Number(match[1]) : undefined;
}

/** A number below the limit for each ID, so that not everybody does the same at once. */
export function offsetOf(id: Id, limit: number): number {
  let value = 7;
  for (let at = 0; at < id.length; at += 1) value = (value * 31 + id.charCodeAt(at)) % limit;
  return value;
}
