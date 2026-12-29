import type { SlotId, StorageProblem } from '../core/save.ts';

/** Envelope exactly as written. */
export type SaveBytes = Uint8Array<ArrayBuffer>;

export interface SlotRecord {
  slotId: SlotId;
  /** Rises with every write and survives deletion, so old tabs stay stale. */
  revision: number;
  current: SaveBytes | null;
  previous: SaveBytes | null;
  /** Last usable game of this slot before a confirmed overwrite. */
  replaced: SaveBytes | null;
  /** Original bytes from before the latest migration. */
  unmigrated: SaveBytes | null;
}

export type SwapResult = { ok: true } | { ok: false; problem: StorageProblem };
export interface Backend {
  /** Rejects with `StorageError` when nothing can be read. */
  read(slotId: SlotId): Promise<SlotRecord>;
  readLastSlot(): Promise<SlotId | null>;
  /** Replaces record and last slot together, or changes nothing. */
  swap(expectedRevision: number, next: SlotRecord, lastSlot: SlotId | null): Promise<SwapResult>;
}

export class StorageError extends Error {
  readonly problem: StorageProblem;

  constructor(problem: StorageProblem, cause?: unknown) {
    super(`Storage: ${problem}`, { cause });
    this.problem = problem;
  }
}

export function emptyRecord(slotId: SlotId): SlotRecord {
  return { slotId, revision: 0, current: null, previous: null, replaced: null, unmigrated: null };
}

/** Guest mode. Everything is gone when the page closes. */
export function memoryBackend(): Backend {
  const records = new Map<SlotId, SlotRecord>();
  let last: SlotId | null = null;
  const get = (slotId: SlotId) => records.get(slotId) ?? emptyRecord(slotId);
  return {
    read: (slotId) => Promise.resolve(structuredClone(get(slotId))),
    readLastSlot: () => Promise.resolve(last),
    swap(expectedRevision, next, lastSlot) {
      if (get(next.slotId).revision !== expectedRevision) {
        return Promise.resolve({ ok: false, problem: 'conflict' });
      }
      records.set(next.slotId, structuredClone(next));
      last = lastSlot;
      return Promise.resolve({ ok: true });
    },
  };
}
