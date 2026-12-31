import type { Balance } from '../core/balance.ts';
import type { ContentPack } from '../core/content.ts';
import { HEALER_DEN } from '../core/content.ts';
import { chance } from '../core/rng.ts';
import type { NpcState } from '../core/state.ts';
import { ZONE_IDS } from '../core/state.ts';
import type { TaskRules } from './calendar.ts';
import { DAWN } from './calendar.ts';
import { clanCats } from './clan.ts';
import { isNear } from './interaction.ts';
import type { ModalRule } from './session.ts';

/** Worst injury first, then the order of IDs. */
const nextPatient = (cats: readonly NpcState[]) =>
  cats.find(({ injury, activity }) => injury === 'wounded' && activity !== 'recovering') ??
  cats.find(({ injury, activity }) => injury === 'bruised' && activity !== 'recovering');

/** Growing herbs, the stock at the healer's den and her daily treatment. */
export function createHerbs(
  { herbs, movement }: Balance,
  { pois }: Pick<ContentPack, 'pois'>,
): { tasks: TaskRules; modal: ModalRule } {
  const den = pois.find(({ id }) => id === HEALER_DEN);
  if (!den) throw new Error(`Missing place ${HEALER_DEN}`);

  return {
    tasks: {
      /** At dawn, right after the new weather. */
      weather(state, { day, season, minuteOfDay }) {
        const picked = ZONE_IDS.some((zone) => state.world.zones[zone].spots.length > 0);
        if (minuteOfDay !== DAWN || !picked) return undefined;
        const rng = { ...state.rng };
        const zones = { ...state.world.zones };
        for (const zone of ZONE_IDS) {
          const spots = zones[zone].spots.flatMap((spot) => {
            if (spot.readyDay > day) return [spot];
            const grows = season !== 'leafbare' || chance(rng, 'world', herbs.winterChance);
            return grows ? [] : [{ ...spot, readyDay: day + 1 }];
          });
          zones[zone] = { ...zones[zone], spots };
        }
        return { patch: { rng, world: { ...state.world, zones } } };
      },

      /** She gathers first, so the bundle of this day can already help. */
      healer(state) {
        const healer = Object.values(state.npcs).find(
          ({ role, clan }) => role === 'healer' && clan === 'thunder',
        );
        const canGather = healer?.injury === 'none' && !healer.binding;
        const gathered = canGather && state.herbStock < herbs.healerStock ? 1 : 0;
        const stock = state.herbStock + gathered;
        const patient = nextPatient(clanCats(state.npcs));
        if (!patient) return gathered ? { patch: { herbStock: stock } } : undefined;
        const method = stock > 0 ? 'herb' : 'rest';
        const treated: NpcState =
          method === 'herb'
            ? { ...patient, injury: 'none' }
            : // Healed at the next dawn.
              { ...patient, activity: 'recovering' };
        return {
          patch: {
            herbStock: method === 'herb' ? stock - 1 : stock,
            npcs: { ...state.npcs, [patient.id]: treated },
          },
          facts: [
            {
              type: 'treated',
              actor: healer?.id ?? 'thunder',
              payload: { npc: patient.id, method },
            },
          ],
        };
      },
    },

    modal(state, command) {
      if (command.type !== 'DeliverHerb' || !isNear(state, den, movement.interactionRange)) return;
      const { player, herbStock } = state;
      const { items } = command;
      const isOwn = items.every((id) => player.herbs.some((herb) => herb.id === id));
      const room = herbs.maxStock - herbStock;
      if (!isOwn || new Set(items).size !== items.length || room <= 0) return;
      const accepted = items.slice(0, room);
      if (accepted.length === 0) return;
      const after = herbStock + accepted.length;
      return {
        patch: {
          herbStock: after,
          player: {
            ...player,
            herbs: player.herbs.filter(({ id }) => !accepted.includes(id)),
          },
        },
        facts: [
          {
            type: 'herbsDelivered',
            actor: 'player',
            payload: { items: accepted, before: herbStock, after },
          },
        ],
      };
    },
  };
}
