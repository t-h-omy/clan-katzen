import type { DomainFact, FactType } from '../../src/game/core/commands.ts';
import { allocateId } from '../../src/game/core/ids.ts';
import type { GameState } from '../../src/game/core/state.ts';

export type PayloadOf<K extends FactType> = Extract<DomainFact, { type: K }>['payload'];

/** A fact with the next free number, exactly as the coordinator would stamp it. */
export function factOf<K extends FactType>(
  { world, tick }: Pick<GameState, 'world' | 'tick'>,
  type: K,
  payload: PayloadOf<K>,
  actor = 'player',
): DomainFact {
  const eventId = allocateId(world, 'fact');
  return { type, payload, actor, eventId, tick, step: world.activeStep } as unknown as DomainFact;
}
