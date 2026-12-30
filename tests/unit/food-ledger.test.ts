import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY, tickAt } from '../../src/game/core/clock.ts';
import {
  closePileLedger,
  openPileLedger,
  pileLedgerTotals,
  recordPileEntry,
  type PileEntry,
  type PileLedger,
} from '../../src/game/systems/food-ledger.ts';

const entry = (
  key: string,
  tick: number,
  kind: PileEntry['kind'],
  portions: number,
): PileEntry => ({
  key,
  tick,
  kind,
  portions,
  actor: 'test',
});

describe('pile accounting', () => {
  it('reconciles the documented first-day example using actual transactions', () => {
    let ledger = openPileLedger(1, 20, 40);
    for (const e of [
      entry('hunt-am', tickAt(1, 540), 'incoming', 9),
      entry('hunt-pm', tickAt(1, 960), 'incoming', 8),
      entry('player-delivery', tickAt(1, 1000), 'incoming', 1),
      entry('npc-meals', tickAt(1, 1080), 'consumed', 16),
      entry('player-meal', tickAt(1, 1140), 'consumed', 1),
    ])
      ledger = recordPileEntry(ledger, e);
    expect(closePileLedger(ledger, 21)).toEqual({
      day: 1,
      opening: 20,
      incoming: 18,
      consumed: 17,
      spoiled: 0,
      outgoing: 0,
      refused: 0,
      closing: 21,
    });
    expect(() => closePileLedger(ledger, 22)).toThrow('does not match inventory');
  });

  it('books dawn spoilage to the closing day, never counts refused stock', () => {
    let ledger = openPileLedger(2, 20, 40);
    ledger = recordPileEntry(ledger, entry('refused', tickAt(2, 960), 'refused', 50));
    ledger = recordPileEntry(ledger, entry('spoil', 2 * TICKS_PER_DAY, 'spoiled', 14));
    expect(closePileLedger(ledger, 6)).toMatchObject({
      day: 2,
      spoiled: 14,
      refused: 50,
      closing: 6,
    });
    expect(() =>
      recordPileEntry(ledger, entry('late', 2 * TICKS_PER_DAY, 'incoming', 1)),
    ).toThrow();
    expect(() =>
      recordPileEntry(
        openPileLedger(3, 6, 40),
        entry('wrong-day', 2 * TICKS_PER_DAY, 'spoiled', 1),
      ),
    ).toThrow();
    expect(() =>
      recordPileEntry(
        openPileLedger(2, 20, 40),
        entry('early', 2 * TICKS_PER_DAY - 1, 'spoiled', 1),
      ),
    ).toThrow();
    const next = openPileLedger(3, 6, 40);
    expect(pileLedgerTotals(next).closing).toBe(6);
  });

  it('rejects double bookings, out-of-order events and impossible stock without mutation', () => {
    const first = openPileLedger(1, 20, 40);
    const ledger = recordPileEntry(first, entry('eat', 20, 'consumed', 1));
    const snapshot = structuredClone(ledger);
    expect(() => recordPileEntry(ledger, entry('eat', 20, 'consumed', 1))).toThrow();
    expect(() => recordPileEntry(ledger, entry('earlier', 19, 'incoming', 1))).toThrow();
    expect(() => recordPileEntry(ledger, entry('too-much', 21, 'incoming', 22))).toThrow();
    expect(() => recordPileEntry(ledger, entry('empty', 21, 'consumed', 20))).toThrow();
    expect(ledger).toEqual(snapshot);
    expect(first.entries).toEqual([]);
  });

  it('rejects unsafe integer totals even for refused deliveries', () => {
    const ledger = recordPileEntry(
      openPileLedger(1, 0, 40),
      entry('one', 0, 'refused', Number.MAX_SAFE_INTEGER),
    );
    expect(() => recordPileEntry(ledger, entry('two', 1, 'refused', 1))).toThrow();
    const huge = openPileLedger(1, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER);
    const withdrawn = recordPileEntry(huge, entry('withdraw', 0, 'consumed', 1));
    expect(() => recordPileEntry(withdrawn, entry('refill', 1, 'incoming', 1))).toThrow();
  });

  it('revalidates persisted-shaped history, including each intermediate balance', () => {
    const opening = openPileLedger(1, 1, 40);
    const badBalance = {
      ...opening,
      entries: [entry('a', 1, 'consumed', 2), entry('b', 2, 'incoming', 2)],
    };
    expect(() => closePileLedger(badBalance, 1)).toThrow();
    const duplicate = {
      ...opening,
      entries: [entry('same', 1, 'incoming', 1), entry('same', 2, 'consumed', 1)],
    };
    expect(() => closePileLedger(duplicate, 1)).toThrow();
    const reversed = {
      ...opening,
      entries: [entry('a', 2, 'incoming', 1), entry('b', 1, 'consumed', 1)],
    };
    expect(() => closePileLedger(reversed, 1)).toThrow();
    const unsafe = {
      ...opening,
      entries: [entry('a', 1, 'refused', Number.MAX_SAFE_INTEGER), entry('b', 2, 'refused', 1)],
    };
    expect(() => closePileLedger(unsafe, 1)).toThrow();
    expect(() =>
      recordPileEntry(opening, {
        ...entry('x', 1, 'incoming', 1),
        actor: ['x'] as unknown as string,
      }),
    ).toThrow();
    expect(() => recordPileEntry(opening, entry('木', 1, 'incoming', 1))).toThrow();
    const extraEntry = { ...entry('extra', 1, 'incoming', 1), memo: { hidden: true } };
    expect(() => recordPileEntry(opening, extraEntry)).toThrow();
    const extraLedger = { ...opening, extra: true };
    expect(() => closePileLedger(extraLedger, 1)).toThrow();
  });

  it('copies prior and new entries so later mutation cannot rewrite earlier ledgers', () => {
    const source = entry('first', 1, 'incoming', 1);
    const first = recordPileEntry(openPileLedger(1, 1, 40), source);
    const second = recordPileEntry(first, entry('next', 2, 'consumed', 1));
    Object.assign(source, { portions: 9 });
    expect(first.entries[0]?.portions).toBe(1);
    Object.assign(second.entries[0] ?? {}, { portions: 2 });
    expect(first.entries[0]?.portions).toBe(1);
  });

  it('reserves enough bounded entries to account for a full pile at dawn', () => {
    const ordinary = Array.from({ length: 984 }, (_, n) =>
      entry(`refused/${String(n)}`, 1, 'refused', 1),
    );
    let ledger: PileLedger = { ...openPileLedger(1, 40, 40), entries: ordinary };
    expect(() => recordPileEntry(ledger, entry('overflow', 2, 'refused', 1))).toThrow('compaction');
    for (let n = 0; n < 40; n += 1) {
      ledger = recordPileEntry(ledger, entry(`spoiled/${String(n)}`, TICKS_PER_DAY, 'spoiled', 1));
    }
    expect(closePileLedger(ledger, 0).spoiled).toBe(40);
    expect(() => recordPileEntry(ledger, entry('extra', TICKS_PER_DAY, 'spoiled', 1))).toThrow();
  });
});
