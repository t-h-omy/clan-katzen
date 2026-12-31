import type { RawEnvelope } from '../../game/persistence/codec.ts';
import type { Json, JsonObject } from '../../game/persistence/json.ts';

export const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** K05/K06 only wrote new characters, before movement and the first map discoveries. */
export function creationDefaults({
  schemaVersion,
  gameVersion,
  reason,
  payload,
}: RawEnvelope): JsonObject {
  if (schemaVersion !== 1 || gameVersion !== '0.1.0' || reason !== 'creation') return payload;
  const { player, world, npcs } = payload;
  if (!isRecord(player) || !isRecord(world) || !isRecord(npcs)) return payload;
  if (
    payload['tick'] !== 0 ||
    world['activeStep'] !== 0 ||
    world['playedTime'] !== 0 ||
    Object.keys(npcs).length !== 0
  )
    return payload;
  // All fields appeared together. A partial set is a damaged current save.
  if (
    'gait' in player ||
    'regenAtStep' in player ||
    'winded' in player ||
    'discoveries' in world ||
    'target' in world
  )
    return payload;
  return {
    ...payload,
    player: { ...player, gait: 'idle', regenAtStep: 0, winded: false },
    world: { ...world, discoveries: [] },
  };
}
