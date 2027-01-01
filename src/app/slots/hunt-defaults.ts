import { content } from '../../game/content/index.ts';
import type { GameState } from '../../game/core/state.ts';
import type { RawEnvelope } from '../../game/persistence/codec.ts';
import type { JsonObject } from '../../game/persistence/json.ts';
import { openQuests } from '../../game/systems/quests.ts';
import { isRecord } from './creation-defaults.ts';

const NEW_IN_PLAYER = ['species', 'scent', 'drinkAtStep', 'action'];

/**
 * Builds before K11 knew no hunt, and their training ended with the first lesson. Such
 * a game has never caught anything, and whoever has finished that lesson begins the next.
 */
export function huntDefaults({ schemaVersion, gameVersion, payload }: RawEnvelope): JsonObject {
  if (schemaVersion !== 1 || gameVersion !== '0.1.0') return payload;
  const { player, world, tutorial, quests, npcs } = payload;
  if (!isRecord(player) || !isRecord(world) || !isRecord(tutorial)) return payload;
  const { zones } = world;
  if (!isRecord(zones) || !isRecord(quests) || !isRecord(npcs)) return payload;
  // All fields appeared together. A partial set is a damaged current save.
  if (
    NEW_IN_PLAYER.some((key) => key in player) ||
    'preyAtStep' in tutorial ||
    Object.values(zones).some((zone) => isRecord(zone) && 'prey' in zone)
  )
    return payload;

  const filled = {
    ...payload,
    player: { ...player, species: [], scent: { isOn: false, step: 0 }, drinkAtStep: 0 },
    tutorial: { ...tutorial, preyAtStep: 0 },
    world: {
      ...world,
      zones: Object.fromEntries(
        Object.entries(zones).map(([id, zone]) => [
          id,
          isRecord(zone) ? { ...zone, prey: [] } : zone,
        ]),
      ),
    },
  };
  const lesson = openQuests(filled as unknown as GameState, content.quests)?.patch;
  return { ...filled, ...lesson } as unknown as JsonObject;
}
