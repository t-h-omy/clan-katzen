import { idSequence } from '../core/ids.ts';
import type { PreyItem, PreyKind } from '../core/state.ts';

/** Portion count from the content catalog, indexed by prey kind. */
type PortionCounts = Readonly<Record<PreyKind, number>>;
const portions = (items: readonly PreyItem[]) =>
  items.reduce((total, item) => total + item.remainingPortions, 0);
const isFresh = (item: PreyItem, tick: number) => item.spoilAtTick > tick;
const checkTick = (tick: number) => {
  if (!Number.isSafeInteger(tick) || tick < 0) throw new RangeError('Invalid food time');
};
const checkIds = (...groups: readonly (readonly PreyItem[])[]) => {
  const ids = groups.flatMap((group) => group.map(({ id }) => id));
  if (new Set(ids).size !== ids.length) throw new RangeError('Prey item has more than one owner');
};

/** Partition one owner's pieces for the dawn scheduler and its waste ledger. */
export function separateSpoiled(items: readonly PreyItem[], tick: number) {
  checkTick(tick);
  checkIds(items);
  const fresh = items.filter((item) => isFresh(item, tick));
  const spoiled = items.filter((item) => !isFresh(item, tick));
  return { fresh, spoiled, wastedPortions: portions(spoiled) };
}

/**
 * Plan a whole-piece transfer, with intact pieces first and input order within
 * each group. Invalid or stale inventory is the caller's concern;
 * this helper does not authorize an interaction or consume expired prey.
 * The scheduler must remove and account for spoilage before this operation;
 * remaining expired pile entries still occupy capacity until then.
 */
export function depositPieces(
  bag: readonly PreyItem[],
  pile: readonly PreyItem[],
  capacity: number,
  counts: PortionCounts,
  tick: number,
) {
  checkTick(tick);
  if (!Number.isSafeInteger(capacity) || capacity < 0)
    throw new RangeError('Invalid pile capacity');
  checkIds(bag, pile);
  const intact = (item: PreyItem) => item.remainingPortions === counts[item.kind];
  const candidates = [...bag.filter(intact), ...bag.filter((item) => !intact(item))];
  let room = Math.max(0, capacity - portions(pile));
  const accepted: PreyItem[] = [];
  for (const item of candidates) {
    if (!isFresh(item, tick) || item.remainingPortions > room) continue;
    accepted.push(item);
    room -= item.remainingPortions;
  }
  const transferred = new Set(accepted.map(({ id }) => id));
  return {
    bag: bag.filter(({ id }) => !transferred.has(id)),
    pile: [...pile, ...accepted],
    accepted,
  };
}

/** Consume exactly one fresh portion, by expiry, catch time, then stable ID. */
export function consumeOldest(pile: readonly PreyItem[], tick: number) {
  checkTick(tick);
  checkIds(pile);
  const first = pile
    .filter((item) => isFresh(item, tick))
    .toSorted(
      (a, b) =>
        a.spoilAtTick - b.spoilAtTick ||
        a.caughtAtTick - b.caughtAtTick ||
        (idSequence(a.id) ?? Infinity) - (idSequence(b.id) ?? Infinity) ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    )[0];
  if (!first) return { pile: [...pile], consumed: undefined };
  return {
    pile: pile.flatMap((item) =>
      item.id !== first.id
        ? [item]
        : item.remainingPortions > 1
          ? [{ ...item, remainingPortions: item.remainingPortions - 1 }]
          : [],
    ),
    consumed: first.id,
  };
}
