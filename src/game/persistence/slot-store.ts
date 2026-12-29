import type { SaveEnvelope, SaveProblem, SlotId, StorageProblem } from '../core/save.ts';
import { SLOT_IDS } from '../core/save.ts';
import type { GameState } from '../core/state.ts';
import type { Backend, SaveBytes, SlotRecord } from './backend.ts';
import { StorageError } from './backend.ts';
import type { Codec, Decoded } from './codec.ts';

export type StoreProblem = SaveProblem | StorageProblem | 'occupied' | 'empty';
export interface Failure {
  ok: false;
  problem: StoreProblem;
  details: string[];
}
export type WriteResult = { ok: true; revision: number; envelope: SaveEnvelope } | Failure;

/** What the player can do with a slot. Never leads to an automatic new game. */
export type SlotRead = { slotId: SlotId; revision: number } & (
  | { status: 'empty' }
  /** `corrections` names what a changed map moved. */
  | { status: 'ready'; envelope: SaveEnvelope; corrections: string[] }
  /** The latest save is damaged. Offer the dated earlier one. */
  | {
      status: 'previous';
      envelope: SaveEnvelope;
      corrections: string[];
      problem: SaveProblem;
    }
  /** Needs `migrate` after the player agreed. */
  | { status: 'older' }
  /** Written by a newer game. Leave it alone. */
  | { status: 'newer' }
  /** Both generations are damaged. */
  | { status: 'lost'; problem: SaveProblem }
);
export interface SaveFile {
  name: string;
  bytes: SaveBytes;
}
export type ExportResult = { ok: true; file: SaveFile } | Failure;
export type ExportSource = 'latest' | 'replaced' | 'unmigrated';
export interface ImportOptions {
  /** The player confirmed replacing the game in this slot. */
  overwrite: boolean;
  /** The player agreed to convert an older save. */
  migrate: boolean;
}

/** Every write names the revision it is based on. Older tabs get `conflict`. */
export interface SlotStore {
  inspect(slotId: SlotId): Promise<SlotRead>;
  /** Last written slot, or the one with the newest usable save. */
  lastPlayable(): Promise<SlotRead | undefined>;
  create(
    slotId: SlotId,
    expected: number,
    state: GameState,
    overwrite: boolean,
  ): Promise<WriteResult>;
  commit(slotId: SlotId, expected: number, state: GameState): Promise<WriteResult>;
  migrate(slotId: SlotId, expected: number): Promise<WriteResult>;
  importFile(
    slotId: SlotId,
    expected: number,
    bytes: SaveBytes,
    options: ImportOptions,
  ): Promise<WriteResult>;
  exportSlot(slotId: SlotId, source?: ExportSource): Promise<ExportResult>;
  /** For a running game that could not be saved. */
  emergencyExport(slotId: SlotId, state: GameState): Promise<ExportResult>;
  /** Deletes the game and its backups. */
  remove(slotId: SlotId, expected: number): Promise<{ ok: true; revision: number } | Failure>;
}

const fail = (problem: StoreProblem, details: string[] = []): Failure => ({
  ok: false,
  problem,
  details,
});
const failed = (error: unknown): Failure =>
  fail(
    error instanceof StorageError ? error.problem : 'unavailable',
    error instanceof Error ? [error.message] : [],
  );
/** Damaged bytes are no backup. Bytes of another schema are. */
const usable = (save: Decoded | null) =>
  save !== null && (save.ok || save.problem === 'olderSchema' || save.problem === 'newerSchema');
const isOccupied = ({ current, previous }: SlotRecord) => current !== null || previous !== null;

function fileName({ player, day }: GameState, suffix = ''): string {
  return `donnerclan_${player.currentName}_tag-${day}${suffix}.json`;
}

export function createSlotStore(backend: Backend, codec: Codec): SlotStore {
  const queues = new Map<SlotId, Promise<unknown>>();
  /** One operation per slot at a time. */
  const inOrder = <T>(slotId: SlotId, work: () => Promise<T>): Promise<T> => {
    const run = (queues.get(slotId) ?? Promise.resolve()).then(work);
    queues.set(
      slotId,
      run.catch(() => undefined),
    );
    return run;
  };
  const write = <T>(slotId: SlotId, work: () => Promise<T | Failure>): Promise<T | Failure> =>
    inOrder(slotId, () => work().catch(failed));

  const decode = (bytes: SaveBytes | null) => (bytes ? codec.decode(bytes, 'slot') : null);
  const generations = async (record: SlotRecord) => ({
    current: await decode(record.current),
    previous: await decode(record.previous),
  });

  const inspectNow = async (slotId: SlotId): Promise<SlotRead> => {
    const record = await backend.read(slotId);
    const base = { slotId, revision: record.revision };
    const { current, previous } = await generations(record);
    if (!current && !previous) return { ...base, status: 'empty' };
    if (current?.ok) {
      const { envelope, corrections } = current;
      return { ...base, status: 'ready', envelope, corrections };
    }
    if (current?.problem === 'newerSchema') return { ...base, status: 'newer' };
    if (current?.problem === 'olderSchema') return { ...base, status: 'older' };
    const problem = current?.problem ?? 'malformed';
    if (previous?.ok) {
      const { envelope, corrections } = previous;
      return { ...base, status: 'previous', envelope, corrections, problem };
    }
    if (previous?.problem === 'olderSchema') return { ...base, status: 'older' };
    return { ...base, status: 'lost', problem };
  };

  /** Encodes and swaps. The backend compares the revision again while writing. */
  const install = async (
    record: SlotRecord,
    state: GameState,
    parentSaveId: string | null,
    backups: Pick<SlotRecord, 'previous' | 'replaced' | 'unmigrated'>,
  ): Promise<WriteResult> => {
    const { slotId } = record;
    const encoded = await codec.encode({ slotId, parentSaveId, payload: state });
    if (!encoded.ok) return encoded;
    const revision = record.revision + 1;
    const next = { slotId, revision, current: encoded.bytes, ...backups };
    const swapped = await backend.swap(record.revision, next, slotId);
    if (!swapped.ok) return fail(swapped.problem);
    return { ok: true, revision, envelope: encoded.envelope };
  };

  /** Starts a new lineage and keeps the last usable game as a backup. */
  const replace = async (
    slotId: SlotId,
    expected: number,
    overwrite: boolean,
    state: GameState,
    parentSaveId: string | null,
    unmigrated?: SaveBytes,
  ): Promise<WriteResult> => {
    const record = await backend.read(slotId);
    if (record.revision !== expected) return fail('conflict');
    if (isOccupied(record) && !overwrite) return fail('occupied');
    const { current, previous } = await generations(record);
    let { replaced } = record;
    if (usable(current)) replaced = record.current;
    else if (usable(previous)) replaced = record.previous;
    return install(record, state, parentSaveId, {
      previous: null,
      replaced,
      unmigrated: unmigrated ?? record.unmigrated,
    });
  };

  return {
    inspect: (slotId) => inOrder(slotId, () => inspectNow(slotId)),

    async lastPlayable() {
      const playable = (read: SlotRead) =>
        read.status === 'ready' || read.status === 'previous' || read.status === 'older';
      const last = await backend.readLastSlot();
      if (last) {
        const read = await this.inspect(last);
        if (playable(read)) return read;
      }
      const dateOf = (read: SlotRead) => ('envelope' in read ? read.envelope.createdAt : '');
      const reads = await Promise.all(SLOT_IDS.map((slotId) => this.inspect(slotId)));
      return reads
        .filter(playable)
        .reduce<SlotRead | undefined>(
          (best, read) => (!best || dateOf(read) > dateOf(best) ? read : best),
          undefined,
        );
    },

    create: (slotId, expected, state, overwrite) =>
      write(slotId, () => replace(slotId, expected, overwrite, state, null)),

    commit: (slotId, expected, state) =>
      write(slotId, async () => {
        const record = await backend.read(slotId);
        if (record.revision !== expected) return fail('conflict');
        if (!isOccupied(record)) return fail('empty');
        const { current, previous } = await generations(record);
        if (current?.ok === false && current.problem === 'newerSchema') return fail('newerSchema');
        const parent = [current, previous].find((save) => save?.ok);
        return install(record, state, parent?.ok ? parent.envelope.saveId : null, {
          // A damaged save never pushes out the valid one before it.
          previous: usable(current) ? record.current : record.previous,
          replaced: record.replaced,
          unmigrated: record.unmigrated,
        });
      }),

    migrate: (slotId, expected) =>
      write(slotId, async () => {
        const record = await backend.read(slotId);
        if (record.revision !== expected) return fail('conflict');
        const { current } = await generations(record);
        const original = usable(current) ? record.current : record.previous;
        if (!original) return fail('empty');
        const migrated = await codec.migrate(original, 'slot');
        if (!migrated.ok) return migrated;
        const { payload, saveId } = migrated.envelope;
        return install(record, payload, saveId, {
          previous: record.previous,
          replaced: record.replaced,
          unmigrated: original,
        });
      }),

    importFile: (slotId, expected, bytes, options) =>
      write(slotId, async () => {
        let decoded = await codec.decode(bytes, 'file');
        const isOlder = !decoded.ok && decoded.problem === 'olderSchema';
        if (isOlder && options.migrate) decoded = await codec.migrate(bytes, 'file');
        if (!decoded.ok) return decoded;
        const { payload, saveId } = decoded.envelope;
        const original = isOlder ? bytes : undefined;
        return replace(slotId, expected, options.overwrite, payload, saveId, original);
      }),

    exportSlot: (slotId, source = 'latest') =>
      write(slotId, async (): Promise<ExportResult> => {
        const record = await backend.read(slotId);
        if (source === 'latest') {
          for (const bytes of [record.current, record.previous]) {
            const save = await decode(bytes);
            if (!bytes || !save?.ok) continue;
            const { payload, parentSaveId } = save.envelope;
            const name = fileName(payload);
            if (save.corrections.length === 0) return { ok: true, file: { name, bytes } };
            // The stored bytes would be refused when imported again.
            const encoded = await codec.encode({ slotId, parentSaveId, payload });
            return encoded.ok ? { ok: true, file: { name, bytes: encoded.bytes } } : encoded;
          }
          return fail('empty');
        }
        const bytes = record[source];
        if (!bytes) return fail('empty');
        return { ok: true, file: { name: `donnerclan_sicherung_platz-${slotId}.json`, bytes } };
      }),

    async emergencyExport(slotId, state) {
      try {
        const encoded = await codec.encode({ slotId, parentSaveId: null, payload: state });
        if (!encoded.ok) return encoded;
        return { ok: true, file: { name: fileName(state, '_notexport'), bytes: encoded.bytes } };
      } catch (error) {
        return failed(error);
      }
    },

    remove: (slotId, expected) =>
      write(slotId, async () => {
        const last = await backend.readLastSlot();
        const revision = expected + 1;
        const next = {
          slotId,
          revision,
          current: null,
          previous: null,
          replaced: null,
          unmigrated: null,
        };
        const swapped = await backend.swap(expected, next, last === slotId ? null : last);
        return swapped.ok ? { ok: true, revision } : fail(swapped.problem);
      }),
  };
}
