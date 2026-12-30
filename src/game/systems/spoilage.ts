import { ZONE_IDS, type GameState, type PreyItem, type ZoneId } from '../core/state.ts';
import { separateSpoiled } from './food-items.ts';

export interface SpoilageReceipt {
  owner: { kind: 'bag' } | { kind: 'pile' } | { kind: 'ground'; zone: ZoneId };
  item: PreyItem;
}

/**
 * Partition the owners currently represented in GameState. This is not a full
 * scheduler handler: companion bags and a persisted daily ledger do not exist
 * yet. The future handler must include them and book every returned receipt.
 */
export function spoilPresentOwners(state: Readonly<GameState>, tick: number) {
  if (!Number.isSafeInteger(tick) || tick < 0) throw new RangeError('Invalid food time');
  const all = [
    ...state.player.prey,
    ...state.freshKill,
    ...ZONE_IDS.flatMap((zone) => state.world.zones[zone].ground.map(({ item }) => item)),
  ];
  if (new Set(all.map(({ id }) => id)).size !== all.length) {
    throw new RangeError('Prey item has more than one owner');
  }
  const bag = separateSpoiled(state.player.prey, tick);
  const pile = separateSpoiled(state.freshKill, tick);
  const receipts: SpoilageReceipt[] = [
    ...bag.spoiled.map((item): SpoilageReceipt => ({ owner: { kind: 'bag' }, item })),
    ...pile.spoiled.map((item): SpoilageReceipt => ({ owner: { kind: 'pile' }, item })),
  ];
  const zones = { ...state.world.zones };
  for (const zone of ZONE_IDS) {
    const current = zones[zone];
    const fresh = current.ground.filter(({ item }) => item.spoilAtTick > tick);
    const spoiled = current.ground.filter(({ item }) => item.spoilAtTick <= tick);
    for (const { item } of spoiled) receipts.push({ owner: { kind: 'ground', zone }, item });
    zones[zone] = { ...current, ground: fresh };
  }
  const next = {
    ...state,
    player: { ...state.player, prey: bag.fresh },
    freshKill: pile.fresh,
    world: { ...state.world, zones },
  };
  return {
    state: next,
    receipts,
    wastedPortions: receipts.reduce((sum, { item }) => sum + item.remainingPortions, 0),
  };
}
