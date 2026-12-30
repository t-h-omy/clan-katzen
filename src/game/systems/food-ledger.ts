import { TICKS_PER_DAY } from '../core/clock.ts';

/** A rejected potential delivery never changes the pile. */
export type PileEntryKind = 'incoming' | 'consumed' | 'spoiled' | 'outgoing' | 'refused';
export interface PileEntry {
  /** Unique event key within this day, allocated by the owning transaction. */
  readonly key: string;
  readonly tick: number;
  readonly kind: PileEntryKind;
  readonly portions: number;
  readonly actor: string;
  readonly itemId?: string;
}
export interface PileLedger {
  readonly day: number;
  readonly opening: number;
  readonly capacity: number;
  readonly entries: readonly PileEntry[];
}

// Prototype bound; production needs compaction and source-attributed summaries.
const MAX_ENTRIES = 1024;
const RESERVED_SPOILAGE_ENTRIES = 40;
const amount = (value: number) => Number.isSafeInteger(value) && value >= 0;
const validKey = (value: unknown) =>
  typeof value === 'string' && /^[A-Za-z0-9_./:-]{1,128}$/.test(value);
const KINDS: readonly PileEntryKind[] = ['incoming', 'consumed', 'spoiled', 'outgoing', 'refused'];
const LEDGER_FIELDS = new Set(['day', 'opening', 'capacity', 'entries']);
const ENTRY_FIELDS = new Set(['key', 'tick', 'kind', 'portions', 'actor', 'itemId']);

/**
 * Detached prototype. Do not persist or connect to gameplay until it can
 * compact entries and preserve source-attributed summaries without data loss.
 */
export function openPileLedger(day: number, opening: number, capacity: number): PileLedger {
  if (
    !Number.isSafeInteger(day) ||
    day < 1 ||
    !Number.isSafeInteger(day * TICKS_PER_DAY) ||
    !amount(capacity) ||
    !amount(opening) ||
    opening > capacity
  )
    throw new RangeError('Invalid pile ledger opening');
  return { day, opening, capacity, entries: [] };
}

/** Totals count actual transactions only; refused potential is reported separately. */
export function pileLedgerTotals(ledger: PileLedger) {
  const candidate: unknown = ledger;
  if (
    !candidate ||
    typeof candidate !== 'object' ||
    Array.isArray(candidate) ||
    Object.keys(candidate).some((key) => !LEDGER_FIELDS.has(key))
  )
    throw new RangeError('Invalid pile ledger');
  openPileLedger(ledger.day, ledger.opening, ledger.capacity);
  if (!Array.isArray(ledger.entries) || ledger.entries.length > MAX_ENTRIES)
    throw new RangeError('Invalid pile ledger entries');
  const totals = { incoming: 0, consumed: 0, spoiled: 0, outgoing: 0, refused: 0 };
  const start = (ledger.day - 1) * TICKS_PER_DAY;
  const end = ledger.day * TICKS_PER_DAY;
  let lastTick = start;
  let closing = ledger.opening;
  let ordinaryEntries = 0;
  const keys = new Set<string>();
  const entries: readonly unknown[] = ledger.entries;
  for (const raw of entries) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
      throw new RangeError('Invalid pile ledger entry');
    const entry = raw as PileEntry;
    if (
      Object.keys(raw).some((key) => !ENTRY_FIELDS.has(key)) ||
      !validKey(entry.key) ||
      !validKey(entry.actor) ||
      (entry.itemId !== undefined && !validKey(entry.itemId)) ||
      !Number.isSafeInteger(entry.tick) ||
      entry.tick < lastTick ||
      entry.tick > end ||
      (entry.kind === 'spoiled' ? entry.tick !== end : entry.tick === end) ||
      !amount(entry.portions) ||
      entry.portions === 0 ||
      !KINDS.includes(entry.kind) ||
      keys.has(entry.key)
    )
      throw new RangeError('Invalid pile ledger entry');
    keys.add(entry.key);
    lastTick = entry.tick;
    if (entry.kind !== 'spoiled') ordinaryEntries += 1;
    if (ordinaryEntries > MAX_ENTRIES - RESERVED_SPOILAGE_ENTRIES)
      throw new RangeError('Pile ledger needs compaction');
    totals[entry.kind] += entry.portions;
    if (entry.kind === 'incoming') closing += entry.portions;
    else if (entry.kind !== 'refused') closing -= entry.portions;
    if (
      Object.values(totals).some((value) => !amount(value)) ||
      !amount(ledger.opening + totals.incoming) ||
      !amount(closing) ||
      closing > ledger.capacity
    )
      throw new RangeError('Pile ledger out of bounds');
  }
  return { ...totals, closing };
}

/**
 * Record one authorized mutation. A repeated key is rejected rather than
 * silently crediting it twice; the coordinator owns idempotent event delivery.
 * Dawn spoilage is charged to the closing day before its account is archived.
 */
export function recordPileEntry(ledger: PileLedger, entry: PileEntry): PileLedger {
  const next = {
    ...ledger,
    entries: [...ledger.entries.map((prior) => ({ ...prior })), { ...entry }],
  };
  pileLedgerTotals(next);
  return next;
}

/** Check the physical pile before retaining a finished account or opening the next. */
export function closePileLedger(ledger: PileLedger, actualPortions: number) {
  const totals = pileLedgerTotals(ledger);
  if (!amount(actualPortions) || totals.closing !== actualPortions) {
    throw new RangeError('Pile ledger does not match inventory');
  }
  return { day: ledger.day, opening: ledger.opening, ...totals };
}
