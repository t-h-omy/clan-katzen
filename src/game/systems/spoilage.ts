import { ZONE_IDS, type GameState, type PreyItem, type ZoneId } from '../core/state.ts';
import { separateSpoiled } from './food-items.ts';

export interface SpoilageReceipt {
  owner: { kind: 'bag' } | { kind: 'pile' } | { kind: 'ground'; zone: ZoneId };
  item: PreyItem;
}

/**
 * Takes expired prey from every owner in the state and lists it for the account
 * of the day. Bags of companions must join the owners once they exist.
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
  return {
    state: {
      ...state,
      player: { ...state.player, prey: bag.fresh },
      freshKill: pile.fresh,
      world: { ...state.world, zones },
    },
    receipts,
  };
}
