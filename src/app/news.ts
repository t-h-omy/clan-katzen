import type { DomainFact } from '../game/core/commands.ts';
import type { News } from '../ui/game/port.ts';

function newsOf(fact: DomainFact, isInCamp: boolean): News | undefined {
  switch (fact.type) {
    case 'dayOpened':
      return { kind: 'day', day: fact.payload.day };
    case 'preySpoiled': {
      const { bag: portions } = fact.payload;
      return portions > 0 ? { kind: 'spoiled', portions } : undefined;
    }
    case 'emergencyStarted':
      return { kind: 'emergency' };
    case 'supplyLow':
      return { kind: 'low' };
    case 'stockChanged': {
      const { before, after, cause } = fact.payload;
      const isHunt = cause === 'hunt' || cause === 'emergency';
      return isHunt && isInCamp ? { kind: 'hunters', portions: after - before } : undefined;
    }
    default:
      return undefined;
  }
}

/** What a step tells the player about the clan. Only in camp they see hunters come home. */
export function newsFrom(facts: readonly DomainFact[], isInCamp: boolean): readonly News[] {
  const news = facts.flatMap((fact) => newsOf(fact, isInCamp) ?? []);
  // The new day introduces what else its first moment has brought.
  return [
    ...news.filter(({ kind }) => kind === 'day'),
    ...news.filter(({ kind }) => kind !== 'day'),
  ];
}
