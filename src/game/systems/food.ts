import type { Balance } from '../core/balance.ts';
import type { FactDraft, Transfer } from '../core/commands.ts';
import type { ContentPack } from '../core/content.ts';
import { HEALER_DEN, PILE } from '../core/content.ts';
import type { Id } from '../core/ids.ts';
import { allocateId } from '../core/ids.ts';
import { book, portionsOf } from '../core/ledger.ts';
import type { GameState, PreyItem, PreyKind } from '../core/state.ts';
import type { World } from '../world/world.ts';
import { clanCats, isInNeed } from './clan.ts';
import { consumeOldest, depositPieces, oldestFresh } from './food-items.ts';
import { freeSpot, MAX_ON_GROUND } from './ground.ts';
import { isInRange, isNear } from './interaction.ts';
import type { Change, ModalRule } from './session.ts';

/** Counts as full, because the HUD shows 100. */
const FULL = 99.5;

/** What speaks against eating now. The player decides, but never by accident. */
export interface MealDoubts {
  /** Cats in need that would go short. */
  short: boolean;
  /** Reputation that this meal costs. */
  penalty: number;
  /** Already full, so most of the portion is wasted. */
  full: boolean;
}
/** What happens to a cat that is offered a meal from the pile. */
export type OfferAnswer = 'eats' | 'thanks' | 'empty';
export type RationAnswer =
  { ok: true } | { ok: false; reason: 'tooFar' | 'notNeeded' | 'hasFood' | 'waiting' };

export interface Food {
  /** True within reach of the pile or the healer's den. */
  isAt: (state: Readonly<GameState>, place: typeof PILE | typeof HEALER_DEN) => boolean;
  doubts: (state: Readonly<GameState>, from: 'bag' | 'pile') => MealDoubts;
  ration: (state: Readonly<GameState>) => RationAnswer;
  offerTo: (state: Readonly<GameState>, npc: Id) => OfferAnswer;
  /** Undefined while the pile is empty. The one who offers fetches the portion. */
  offer: (state: Readonly<GameState>, npc: Id) => Change | undefined;
  modal: ModalRule;
}

const take = (items: readonly PreyItem[], id: Id): PreyItem[] =>
  items.flatMap((item) => {
    if (item.id !== id) return [item];
    return item.remainingPortions > 1
      ? [{ ...item, remainingPortions: item.remainingPortions - 1 }]
      : [];
  });

/** Everything the player does with prey, always between two steps and all at once. */
export function createFood(
  balance: Balance,
  { prey, pois }: Pick<ContentPack, 'prey' | 'pois'>,
  world: World,
): Food {
  const { food, needs, movement } = balance;
  const reach = movement.interactionRange;
  const place = (id: Id) => {
    const found = pois.find((poi) => poi.id === id);
    if (!found) throw new Error(`Missing place ${id}`);
    return found;
  };
  const places = { [PILE]: place(PILE), [HEALER_DEN]: place(HEALER_DEN) };
  const counts = Object.fromEntries(prey.map((def) => [def.id, def.portions])) as Record<
    PreyKind,
    number
  >;

  const isAt: Food['isAt'] = (state, id) => isNear(state, places[id], reach);

  const doubts: Food['doubts'] = (state, from) => {
    const { player, schedule, freshKill, tutorial } = state;
    const waiting = clanCats(state.npcs).filter(
      (cat) => isInNeed(cat) && !schedule.needs[cat.id]?.meal,
    ).length;
    const left = portionsOf(freshKill) - (from === 'pile' ? 1 : 0);
    const short = waiting > 0 && left < waiting;
    const isPunished = short && !schedule.daily.breach && tutorial.stage !== 'T03';
    return {
      short,
      penalty: isPunished ? Math.min(food.breachReputation, player.reputation) : 0,
      full: player.hunger >= FULL,
    };
  };

  /** A meal ends the hour of starving that was running. */
  const satisfied = (player: GameState['player'], amount: number): GameState['player'] => ({
    ...player,
    hunger: Math.min(100, player.hunger + amount),
    ...(player.starvingTicks !== undefined && { starvingTicks: 0 }),
  });

  const deposit = (state: Readonly<GameState>, ids: readonly Id[]): Change | undefined => {
    const { player, freshKill, tick } = state;
    const chosen = ids.flatMap((id) => player.prey.filter((item) => item.id === id));
    if (!isAt(state, PILE) || chosen.length !== ids.length) return undefined;
    if (new Set(ids).size !== ids.length) return undefined;
    const { accepted, pile } = depositPieces(chosen, freshKill, food.pileCapacity, counts, tick);
    if (accepted.length === 0) return undefined;
    const before = portionsOf(freshKill);
    const facts: FactDraft[] = accepted.map((item) => ({
      type: 'preyDeposited',
      actor: 'player',
      payload: {
        itemId: item.id,
        portions: item.remainingPortions,
        source: 'player',
        destination: PILE,
        caughtAtTick: item.caughtAtTick,
        origin: item.rootCatchId,
      },
    }));
    const after = portionsOf(pile);
    facts.push({
      type: 'stockChanged',
      actor: 'player',
      payload: { before, after, cause: 'delivery' },
    });
    return {
      patch: {
        player: { ...player, prey: player.prey.filter((item) => !accepted.includes(item)) },
        freshKill: pile,
        schedule: book(state.schedule, ({ incoming }) => {
          const next = { ...incoming };
          for (const { source, remainingPortions } of accepted) next[source] += remainingPortions;
          return { incoming: next };
        }),
      },
      facts,
    };
  };

  const eat = (state: Readonly<GameState>, id: Id, confirmed: boolean): Change | undefined => {
    const { player, freshKill, tick } = state;
    const isCarried = player.prey.some((item) => item.id === id && item.spoilAtTick > tick);
    const isServed = isAt(state, PILE) && oldestFresh(freshKill, tick)?.id === id;
    if (!isCarried && !isServed) return undefined;
    const from = isCarried ? 'bag' : 'pile';
    const { short, penalty, full } = doubts(state, from);
    if ((short || full) && !confirmed) return undefined;

    const eaten = satisfied(player, needs.hungerPerPortion);
    const { reputation } = player;
    const transfer: Transfer = {
      itemId: id,
      portions: 1,
      source: isCarried ? 'player' : PILE,
      destination: 'player',
    };
    const facts: FactDraft[] = [{ type: 'consumed', actor: 'player', payload: transfer }];
    if (!isCarried) {
      const before = portionsOf(freshKill);
      const payload = { before, after: before - 1, cause: 'ownMeal' as const };
      facts.push({ type: 'stockChanged', actor: 'player', payload });
    }
    if (penalty > 0) {
      const after = reputation - penalty;
      const payload = { before: reputation, after, cause: 'ateFirst' as const };
      facts.push({ type: 'reputationChanged', actor: 'player', payload });
    }
    return {
      patch: {
        player: {
          ...eaten,
          prey: isCarried ? take(player.prey, id) : player.prey,
          reputation: reputation - penalty,
        },
        freshKill: isCarried ? freshKill : take(freshKill, id),
        schedule: book(state.schedule, ({ direct, eaten: meals, breach }) => ({
          ...(isCarried
            ? { direct: { ...direct, player: direct.player + 1 } }
            : { eaten: { ...meals, player: meals.player + 1 } }),
          breach: breach || (short && state.tutorial.stage !== 'T03'),
        })),
      },
      facts,
    };
  };

  const drop = (state: Readonly<GameState>, id: Id): Change | undefined => {
    const { player } = state;
    const item = player.prey.find((carried) => carried.id === id);
    const { zone } = player.pos;
    const { ground, ...rest } = state.world.zones[zone];
    if (!item || ground.length >= MAX_ON_GROUND) return undefined;
    const lying = { item, pos: freeSpot(world, movement.radius, player.pos, ground) };
    const { remainingPortions: portions } = item;
    return {
      patch: {
        player: { ...player, prey: player.prey.filter((carried) => carried !== item) },
        world: {
          ...state.world,
          zones: { ...state.world.zones, [zone]: { ...rest, ground: [...ground, lying] } },
        },
      },
      facts: [
        {
          type: 'preyDropped',
          actor: 'player',
          payload: { itemId: id, portions, source: 'player', destination: 'ground' },
        },
      ],
    };
  };

  /** A hungry cat eats at once. For a fed one the portion goes to the pile, if it has room. */
  const give = (state: Readonly<GameState>, target: Id, id: Id): Change | undefined => {
    const { player, schedule, freshKill, tick } = state;
    const cat = clanCats(state.npcs).find((other) => other.id === target);
    const item = player.prey.find((carried) => carried.id === id && carried.spoilAtTick > tick);
    if (!cat || !item) return undefined;
    if (!isInRange(player.pos, cat, reach)) return undefined;
    const rest = { ...player, prey: take(player.prey, id) };
    const handOver = (itemId: Id, destination: Id): FactDraft => ({
      type: 'handedOver',
      actor: 'player',
      payload: { itemId, portions: 1, source: 'player', destination },
    });
    if (!schedule.needs[cat.id]?.meal) {
      const fed = { ...cat, fedToday: true };
      const receipts = { ...schedule.needs, [cat.id]: { meal: { tick, itemId: id } } };
      return {
        patch: {
          player: rest,
          npcs: { ...state.npcs, [cat.id]: fed },
          schedule: book({ ...schedule, needs: receipts }, ({ direct }) => ({
            direct: { ...direct, clan: direct.clan + 1 },
          })),
        },
        facts: [
          handOver(id, cat.id),
          { type: 'fed', actor: cat.id, payload: { npc: cat.id, itemId: id } },
        ],
      };
    }
    const before = portionsOf(freshKill);
    if (before >= food.pileCapacity) return undefined;
    // The last portion keeps its ID. A split one is a new piece of the same catch.
    const ids = { ...state.world };
    const portion =
      item.remainingPortions > 1
        ? { ...item, id: allocateId(ids, 'prey'), remainingPortions: 1 }
        : item;
    return {
      patch: {
        player: rest,
        world: ids,
        freshKill: [...freshKill, portion],
        schedule: book(schedule, ({ incoming }) => ({
          incoming: { ...incoming, [item.source]: incoming[item.source] + 1 },
        })),
      },
      facts: [
        handOver(portion.id, PILE),
        {
          type: 'stockChanged',
          actor: 'player',
          payload: { before, after: before + 1, cause: 'gift' },
        },
      ],
    };
  };

  const offerTo: Food['offerTo'] = ({ schedule, freshKill, tick }, id) => {
    if (schedule.needs[id]?.meal) return 'thanks';
    return oldestFresh(freshKill, tick) ? 'eats' : 'empty';
  };
  /** Counts as the meal of its day, so the next common one passes this cat over. */
  const offer: Food['offer'] = (state, id) => {
    const { schedule, freshKill, tick } = state;
    const cat = clanCats(state.npcs).find((other) => other.id === id);
    if (!cat) return undefined;
    const asked = (payload: { npc: Id; itemId?: Id }): FactDraft => ({
      type: 'mealOffered',
      actor: 'player',
      payload,
    });
    if (offerTo(state, id) === 'thanks') return { facts: [asked({ npc: id })] };
    const { pile, consumed: itemId } = consumeOldest(freshKill, tick);
    if (itemId === undefined) return undefined;
    const before = portionsOf(freshKill);
    const needs = { ...schedule.needs, [id]: { meal: { tick, itemId } } };
    return {
      patch: {
        freshKill: pile,
        npcs: { ...state.npcs, [id]: { ...cat, fedToday: true } },
        schedule: book({ ...schedule, needs }, ({ eaten }) => ({
          eaten: { ...eaten, clan: eaten.clan + 1 },
        })),
      },
      facts: [
        asked({ npc: id, itemId }),
        { type: 'fed', actor: id, payload: { npc: id, itemId } },
        {
          type: 'stockChanged',
          actor: 'player',
          payload: { before, after: before - 1, cause: 'clanMeal' },
        },
      ],
    };
  };

  const ration: Food['ration'] = (state) => {
    const { player, freshKill, schedule, day } = state;
    const { ration: rule } = food;
    if (!isAt(state, HEALER_DEN)) return { ok: false, reason: 'tooFar' };
    if (player.hp >= rule.belowHp && player.hunger >= rule.belowHunger) {
      return { ok: false, reason: 'notNeeded' };
    }
    if (player.prey.length > 0 || freshKill.length > 0) return { ok: false, reason: 'hasFood' };
    const last = schedule.lastRationDay;
    if (last !== undefined && day - last < rule.everyDays) return { ok: false, reason: 'waiting' };
    return { ok: true };
  };

  return {
    isAt,
    doubts,
    ration,
    offerTo,
    offer,
    modal(state, command) {
      switch (command.type) {
        case 'DepositPrey':
          return deposit(state, command.items);
        case 'EatPortion':
          return eat(state, command.item, command.confirmed);
        case 'Drop':
          return drop(state, command.item);
        case 'Give':
          return give(state, command.target, command.item);
        case 'TakeRation': {
          if (!ration(state).ok) return undefined;
          const { player, schedule, day } = state;
          return {
            patch: {
              player: satisfied(player, food.ration.hunger),
              schedule: { ...schedule, lastRationDay: day },
            },
            facts: [{ type: 'rationTaken', actor: 'player', payload: { day } }],
          };
        }
        default:
          return undefined;
      }
    },
  };
}
