import type { Balance } from '../core/balance.ts';
import type { ContentPack, HerbSpotDef } from '../core/content.ts';
import type { Id } from '../core/ids.ts';
import { allocateId } from '../core/ids.ts';
import type { GameState } from '../core/state.ts';
import { inOrder } from './compose.ts';
import { isInRange, isNear } from './interaction.ts';
import type { Change, Phase } from './session.ts';

export const GATHER = 'gather';

export interface Collecting {
  phase: Phase;
  /** Herb spots of the player's zone that carry a bundle. */
  spots: (state: Readonly<GameState>) => HerbSpotDef[];
  /** Why this thing in the player's zone cannot be taken now. */
  refusal: (
    state: Readonly<GameState>,
    id: Id,
  ) => 'gone' | 'tooFar' | 'bagFull' | 'herbsFull' | undefined;
}

/** Picks up single things while the world moves on: dropped prey and wild herbs. */
export function createCollecting(
  { food, herbs, movement }: Balance,
  { herbSpots }: Pick<ContentPack, 'herbSpots'>,
): Collecting {
  const reach = movement.interactionRange;
  const lying = ({ player, world, tick }: Readonly<GameState>, id: Id) =>
    world.zones[player.pos.zone].ground.find(
      ({ item }) => item.id === id && item.spoilAtTick > tick,
    );
  const spots: Collecting['spots'] = ({ player: { pos }, world }) => {
    const { spots: picked } = world.zones[pos.zone];
    return herbSpots.filter(
      ({ id, zone }) => zone === pos.zone && !picked.some((spot) => spot.id === id),
    );
  };
  const growing = (state: Readonly<GameState>, id: Id) =>
    spots(state).find((spot) => spot.id === id);
  const refusal: Collecting['refusal'] = (state, id) => {
    const { player } = state;
    const prey = lying(state, id);
    const herb = growing(state, id);
    if (prey) {
      const target = { id, kind: 'collectible', pos: prey.pos } as const;
      if (!isInRange(player.pos, target, reach)) return 'tooFar';
      return player.prey.length < food.preySlots ? undefined : 'bagFull';
    }
    if (!herb) return 'gone';
    if (!isNear(state, herb, reach)) return 'tooFar';
    return player.herbs.length < food.herbSlots ? undefined : 'herbsFull';
  };

  const collect = (state: Readonly<GameState>, id: Id): Change | undefined => {
    const { player, world } = state;
    const found = lying(state, id);
    if (!found || refusal(state, id)) return undefined;
    const { zone } = player.pos;
    const { ground, ...rest } = world.zones[zone];
    const left = ground.filter((entry) => entry !== found);
    return {
      patch: {
        player: { ...player, prey: [...player.prey, found.item] },
        world: { ...world, zones: { ...world.zones, [zone]: { ...rest, ground: left } } },
      },
      facts: [
        {
          type: 'preyCollected',
          actor: 'player',
          payload: {
            itemId: id,
            portions: found.item.remainingPortions,
            source: 'ground',
            destination: 'player',
          },
        },
      ],
    };
  };

  const gather = (state: Readonly<GameState>, id: Id): Change | undefined => {
    const { player, tick, day } = state;
    const spot = growing(state, id);
    if (!spot || refusal(state, id)) return undefined;
    const { zone, herb: kind } = spot;
    const world = { ...state.world };
    const { spots: picked, ...rest } = world.zones[zone];
    const readyDay = day + herbs.regrowDays;
    world.zones = { ...world.zones, [zone]: { ...rest, spots: [...picked, { id, readyDay }] } };
    const herb = { id: allocateId(world, 'herb'), kind, spotId: id, gatheredTick: tick };
    return {
      patch: { player: { ...player, herbs: [...player.herbs, herb] }, world },
      facts: [{ type: 'herbPicked', actor: 'player', payload: { spot: id, kind } }],
    };
  };

  return {
    spots,
    refusal,
    phase(state, input) {
      const rules = input.commands.flatMap((command): Phase[] => {
        if (command.type === 'Collect') return [(now) => collect(now, command.item)];
        const isGathering = command.type === 'Interact' && command.verb === GATHER;
        return isGathering ? [(now) => gather(now, command.target)] : [];
      });
      return rules.length > 0 ? inOrder(...rules)(state, input) : undefined;
    },
  };
}
