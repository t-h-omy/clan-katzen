import type { StateResult } from '../core/check-state.ts';
import type { SaveEnvelope, SaveProblem, SlotId } from '../core/save.ts';
import { SLOT_IDS } from '../core/save.ts';
import type { GameState } from '../core/state.ts';
import { SAVE_REASONS } from '../core/state.ts';
import type { Json, JsonObject } from './json.ts';
import { canonicalize, parseStrict } from './json.ts';
import { sha256 } from './sha256.ts';

export const MAX_SAVE_BYTES = 5_000_000;

/** Lifts a payload by exactly one schema version. */
export interface Migration {
  from: number;
  migrate(payload: JsonObject): JsonObject;
  /** Problems of the migrated payload. Empty when it is valid. */
  check(payload: JsonObject): string[];
}
export interface Settled {
  state: GameState;
  /** One line per moved thing. */
  corrections: string[];
  /** Things without any legal point. */
  problems: string[];
}
export interface CodecOptions {
  schemaVersion: number;
  gameVersion: string;
  migrations: readonly Migration[];
  /** Fill defaults for an earlier build of this same schema, after checksum verification. */
  readDefaults?(save: RawEnvelope): JsonObject;
  check(payload: unknown): StateResult;
  /** Moves whatever no longer fits the current maps. */
  settle(state: GameState): Settled;
  /** Kept apart from the game's own random numbers. */
  newId(): string;
  now(): Date;
}

export interface Draft {
  slotId: SlotId;
  parentSaveId: string | null;
  payload: GameState;
}
export interface Rejected {
  ok: false;
  problem: SaveProblem;
  details: string[];
}
export type Decoded = { ok: true; envelope: SaveEnvelope; corrections: string[] } | Rejected;
/** A changed map may move things in the player's own slots, never in a foreign file. */
export type SaveSource = 'slot' | 'file';
export interface Encoded {
  ok: true;
  envelope: SaveEnvelope;
  bytes: Uint8Array<ArrayBuffer>;
}
export interface Codec {
  /** Canonical UTF-8 of a complete envelope. Refuses an invalid game. */
  encode(draft: Draft): Promise<Encoded | Rejected>;
  decode(bytes: Uint8Array, source: SaveSource): Promise<Decoded>;
  /** Decodes a save of an older schema. Call only with the player's consent. */
  migrate(bytes: Uint8Array, source: SaveSource): Promise<Decoded>;
}

const ENVELOPE_KEYS = [
  'createdAt',
  'gameVersion',
  'parentSaveId',
  'payload',
  'reason',
  'saveId',
  'schemaVersion',
  'sha256',
  'slotId',
];
export type RawEnvelope = Omit<SaveEnvelope, 'payload'> & { payload: JsonObject };

/** Enough to understand what is wrong. A broken file may have any number of them. */
const MAX_DETAILS = 20;
const reject = (problem: SaveProblem, details: readonly string[] = []): Rejected => ({
  ok: false,
  problem,
  details: details.slice(0, MAX_DETAILS),
});
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export async function digest(payload: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalize(payload));
  // Missing on every page that comes without https from another machine.
  const { subtle } = crypto as Partial<Crypto>;
  const hash = subtle ? new Uint8Array(await subtle.digest('SHA-256', bytes)) : sha256(bytes);
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function isObject(value: Json | undefined): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function isStorageId(value: Json | undefined): boolean {
  return typeof value === 'string' && /^[\w-]{1,64}$/.test(value);
}
function isUtcDate(value: Json | undefined): boolean {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)) {
    return false;
  }
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString() === value;
}

/** Names of the envelope fields that are missing, unknown or invalid. */
function envelopeProblems(value: JsonObject): string[] {
  const oneOf = (list: readonly string[], entry: Json | undefined) =>
    typeof entry === 'string' && list.includes(entry);
  const valid: Record<string, boolean> = {
    schemaVersion:
      Number.isSafeInteger(value['schemaVersion']) && Number(value['schemaVersion']) > 0,
    gameVersion: typeof value['gameVersion'] === 'string' && value['gameVersion'].length <= 64,
    slotId: oneOf(SLOT_IDS, value['slotId']),
    saveId: isStorageId(value['saveId']),
    parentSaveId: value['parentSaveId'] === null || isStorageId(value['parentSaveId']),
    createdAt: isUtcDate(value['createdAt']),
    reason: oneOf(SAVE_REASONS, value['reason']),
    payload: isObject(value['payload']),
    sha256: typeof value['sha256'] === 'string' && /^[0-9a-f]{64}$/.test(value['sha256']),
  };
  return [
    ...ENVELOPE_KEYS.filter((key) => valid[key] !== true),
    ...Object.keys(value).filter((key) => !ENVELOPE_KEYS.includes(key)),
  ];
}

export function createCodec(options: CodecOptions): Codec {
  const { schemaVersion, migrations } = options;

  /** Everything except the rules of the payload's own schema. */
  const open = async (bytes: Uint8Array): Promise<{ ok: true; raw: RawEnvelope } | Rejected> => {
    if (bytes.byteLength > MAX_SAVE_BYTES) return reject('tooLarge');
    let value: Json;
    try {
      const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
      value = parseStrict(decoder.decode(bytes));
    } catch (error) {
      return reject('malformed', [messageOf(error)]);
    }
    if (!isObject(value)) return reject('malformed', ['Not an object']);
    // A newer envelope may differ, so its version is read before its fields.
    const version = value['schemaVersion'];
    if (typeof version === 'number' && Number.isInteger(version) && version > schemaVersion) {
      return reject('newerSchema', [`Schema ${version}`]);
    }
    const problems = envelopeProblems(value);
    if (problems.length > 0) return reject('malformed', problems);
    const raw = value as unknown as RawEnvelope;
    if ((await digest(raw.payload)) !== raw.sha256) return reject('badChecksum');
    return { ok: true, raw };
  };

  const finish = async (raw: RawEnvelope, source: SaveSource): Promise<Decoded> => {
    const checked = options.check(raw.payload);
    if (!checked.ok) return reject('invalidState', checked.problems);
    if (checked.state.checkpoint.reasons[0] !== raw.reason) {
      return reject('invalidState', ['reason']);
    }
    const { state: payload, corrections, problems } = options.settle(checked.state);
    if (problems.length > 0) return reject('invalidState', problems);
    if (corrections.length === 0) {
      return { ok: true, envelope: { ...raw, payload: checked.state }, corrections };
    }
    if (source === 'file') return reject('invalidState', corrections);
    return { ok: true, envelope: { ...raw, payload, sha256: await digest(payload) }, corrections };
  };

  return {
    async encode({ slotId, parentSaveId, payload: current }) {
      const checked = options.check(current);
      if (!checked.ok) return reject('invalidState', checked.problems);
      // Files are never corrected on import, so nothing may lie in an obstacle by then.
      const { state, corrections, problems } = options.settle(checked.state);
      if (problems.length > 0) return reject('invalidState', problems);
      const payload = corrections.length > 0 ? state : checked.state;
      const [reason] = payload.checkpoint.reasons;
      if (!reason) return reject('invalidState', ['reason']);
      const envelope: SaveEnvelope = {
        schemaVersion,
        gameVersion: options.gameVersion,
        slotId,
        saveId: options.newId(),
        parentSaveId,
        createdAt: options.now().toISOString(),
        reason,
        payload,
        sha256: await digest(payload),
      };
      const bytes = new TextEncoder().encode(canonicalize(envelope));
      // A save that could not be imported again must not be written.
      if (bytes.byteLength > MAX_SAVE_BYTES) return reject('tooLarge');
      return { ok: true, envelope, bytes };
    },

    async decode(bytes, source) {
      const opened = await open(bytes);
      if (!opened.ok) return opened;
      if (opened.raw.schemaVersion < schemaVersion) {
        return reject('olderSchema', [`Schema ${opened.raw.schemaVersion}`]);
      }
      const { raw } = opened;
      const payload = options.readDefaults?.(raw) ?? raw.payload;
      if (payload === raw.payload) return finish(raw, source);
      return finish({ ...raw, payload, sha256: await digest(payload) }, source);
    },

    async migrate(bytes, source) {
      const opened = await open(bytes);
      if (!opened.ok) return opened;
      const { raw } = opened;
      if (raw.schemaVersion === schemaVersion) return reject('invalidState', ['Already current']);
      let { payload } = raw;
      for (let version = raw.schemaVersion; version < schemaVersion; version += 1) {
        const step = migrations.find(({ from }) => from === version);
        if (!step) return reject('olderSchema', [`No migration from schema ${version}`]);
        try {
          payload = step.migrate(structuredClone(payload));
        } catch (error) {
          return reject('invalidState', [`Migration from ${version}: ${messageOf(error)}`]);
        }
        const problems = step.check(payload);
        if (problems.length > 0) return reject('invalidState', problems);
      }
      return finish({ ...raw, schemaVersion, payload, sha256: await digest(payload) }, source);
    },
  };
}
