import type { SlotId, StorageProblem } from '../core/save.ts';
import type { Backend, SlotRecord, SwapResult } from './backend.ts';
import { emptyRecord, StorageError } from './backend.ts';

export const DATABASE = 'clan-katzen';
const SLOTS = 'slots';
const POINTERS = 'pointers';
const LAST_SLOT = 'lastSlot';
/** A dead connection does not even tell that it has given up. It gets so long to do so. */
const SILENT_MS = 2000;

function problemOf(error: unknown): StorageProblem {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'QuotaExceededError') return 'quota';
  return name === 'AbortError' ? 'aborted' : 'unavailable';
}

/** Whether a place holds this very save. Another tab could have written the same revision. */
const holds = (found: SlotRecord | undefined, { revision, current }: SlotRecord): boolean =>
  found?.revision === revision &&
  found.current?.length === current?.length &&
  (found.current?.every((byte, index) => byte === current?.[index]) ?? true);

export interface IndexedDbOptions {
  factory: IDBFactory;
  /** Gives up on a database or write lock held by another tab. */
  timeoutMs?: number;
}

export function indexedDbBackend({ factory, timeoutMs = 10_000 }: IndexedDbOptions): Backend {
  let connection: Promise<IDBDatabase> | undefined;

  const open = () =>
    new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory.open(DATABASE, 1);
      let abandoned = false;
      const abandon = (error: StorageError) => {
        abandoned = true;
        clearTimeout(timer);
        reject(error);
      };
      const timer = setTimeout(() => {
        abandon(new StorageError('blocked'));
      }, timeoutMs);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(SLOTS, { keyPath: 'slotId' });
        request.result.createObjectStore(POINTERS);
      };
      request.onerror = () => {
        abandon(new StorageError(problemOf(request.error), request.error));
      };
      request.onsuccess = () => {
        const database = request.result;
        if (abandoned) {
          database.close();
          return;
        }
        clearTimeout(timer);
        const forget = () => {
          connection = undefined;
        };
        // Lets a newer game version in another tab upgrade the database.
        database.onversionchange = () => {
          database.close();
          forget();
        };
        database.onclose = forget;
        resolve(database);
      };
    });

  const connect = () => {
    connection ??= open().catch((error: unknown) => {
      connection = undefined;
      throw error instanceof StorageError ? error : new StorageError(problemOf(error), error);
    });
    return connection;
  };

  /**
   * A phone may cut the connection of a page in the background without telling it. Then the
   * next use fails, or nothing answers any more. In both cases a new connection may help.
   */
  const reconnect = () => {
    void connection?.then(
      (database) => {
        database.close();
      },
      () => undefined,
    );
    connection = undefined;
  };

  const readOnce = async <T>(store: string, key: string): Promise<T | undefined> => {
    const database = await connect();
    return new Promise((resolve, reject) => {
      // A read waits behind the write lock of another tab.
      const timer = setTimeout(() => {
        reconnect();
        reject(new StorageError('blocked'));
      }, timeoutMs);
      try {
        const request = database.transaction(store).objectStore(store).get(key);
        request.onsuccess = () => {
          clearTimeout(timer);
          resolve(request.result as T | undefined);
        };
        request.onerror = () => {
          clearTimeout(timer);
          reject(new StorageError(problemOf(request.error), request.error));
        };
      } catch (error) {
        clearTimeout(timer);
        reject(new StorageError(problemOf(error), error));
      }
    });
  };
  const read = async <T>(store: string, key: string): Promise<T | undefined> => {
    try {
      return await readOnce<T>(store, key);
    } catch (error) {
      if (!(error instanceof StorageError) || error.problem !== 'unavailable') throw error;
      reconnect();
      return readOnce<T>(store, key);
    }
  };

  /** Resolves with nothing if nobody tells whether it has been written. */
  const write = (
    database: IDBDatabase,
    expectedRevision: number,
    next: SlotRecord,
    lastSlot: SlotId | null,
  ) =>
    new Promise<SwapResult | undefined>((resolve) => {
      const transaction = database.transaction([SLOTS, POINTERS], 'readwrite');
      let problem: StorageProblem | undefined;
      const giveUp = (reason: StorageProblem) => {
        problem ??= reason;
        transaction.abort();
      };
      let timer = setTimeout(() => {
        try {
          giveUp('blocked');
        } catch {
          // Already committing. The complete or abort event decides, if one comes at all.
          timer = setTimeout(() => {
            resolve(undefined);
          }, timeoutMs);
          return;
        }
        // From now on nothing can be written any more, whether it tells or not.
        timer = setTimeout(() => {
          resolve({ ok: false, problem: 'blocked' });
        }, SILENT_MS);
      }, timeoutMs);
      transaction.oncomplete = () => {
        clearTimeout(timer);
        resolve({ ok: true });
      };
      transaction.onabort = () => {
        clearTimeout(timer);
        const { error } = transaction;
        resolve({ ok: false, problem: problem ?? (error ? problemOf(error) : 'aborted') });
      };

      const slots = transaction.objectStore(SLOTS);
      const stored = slots.get(next.slotId);
      stored.onsuccess = () => {
        const revision = (stored.result as SlotRecord | undefined)?.revision ?? 0;
        if (revision !== expectedRevision) {
          giveUp('conflict');
          return;
        }
        try {
          slots.put(next);
          transaction.objectStore(POINTERS).put(lastSlot, LAST_SLOT);
        } catch (error) {
          giveUp(problemOf(error));
        }
      };
    });

  return {
    read: async (slotId) => (await read<SlotRecord>(SLOTS, slotId)) ?? emptyRecord(slotId),
    readLastSlot: async () => (await read<SlotId | null>(POINTERS, LAST_SLOT)) ?? null,
    async swap(expectedRevision, next, lastSlot) {
      const attempt = async (): Promise<SwapResult> => {
        try {
          const result = await write(await connect(), expectedRevision, next, lastSlot);
          if (result) return result;
          // The place itself knows whether the save has arrived.
          reconnect();
          const found = await read<SlotRecord>(SLOTS, next.slotId);
          return holds(found, next) ? { ok: true } : { ok: false, problem: 'blocked' };
        } catch (error) {
          const problem = error instanceof StorageError ? error.problem : problemOf(error);
          return { ok: false, problem };
        }
      };
      const first = await attempt();
      if (first.ok || first.problem === 'conflict' || first.problem === 'quota') return first;
      reconnect();
      // Whoever has already waited for so long decides about the next try.
      if (first.problem === 'blocked') return first;
      // Nothing has been written, or the revision would tell.
      return attempt();
    },
  };
}
