import type { Balance } from '../core/balance.ts';
import { inOrder } from './compose.ts';
import { changeBond, changeReputation, remember } from './progression.ts';
import type { QuestRule } from './session.ts';

/** What a cat remembers of a meal from the player's own bag. */
export const WAS_FED = 'fed';

/** Talking and helping bring cats closer. Both have a limit for each day. */
export function createBonds(balance: Balance): QuestRule {
  const { bondFromTalk, bondFromHelp, reputationFromHelp, helpPerDay } = balance.progress;
  return (state, fact) => {
    if (fact.actor !== 'player') return undefined;
    if (fact.type === 'npcTalked') {
      const { npcId } = fact.payload;
      const cat = state.npcs[npcId];
      if (cat?.talksToday === undefined) return undefined;
      const isFirst = cat.talksToday === 0;
      const heard = { ...cat, talksToday: cat.talksToday + 1 };
      return inOrder(
        () => ({ patch: { npcs: { ...state.npcs, [npcId]: heard } } }),
        (now) => (isFirst ? changeBond(now, npcId, bondFromTalk, balance) : undefined),
      )(state, fact);
    }
    if (fact.type !== 'handedOver') return undefined;
    // A portion that goes to the pile instead of the cat helps nobody in particular.
    const { destination: id } = fact.payload;
    const cat = state.npcs[id];
    if (!cat) return undefined;
    const { day, schedule } = state;
    const { daily } = schedule;
    const entry = { day, eventId: fact.eventId, result: WAS_FED, intensity: bondFromHelp };
    return inOrder(
      () => ({ patch: { npcs: { ...state.npcs, [id]: remember(cat, entry) } } }),
      (now) => changeBond(now, id, bondFromHelp, balance),
      (now) => {
        if (daily.helped >= helpPerDay) return undefined;
        const change = changeReputation(now, reputationFromHelp, 'helped');
        if (!change) return undefined;
        const counted = { ...schedule, daily: { ...daily, helped: daily.helped + 1 } };
        return { ...change, patch: { ...change.patch, schedule: counted } };
      },
    )(state, fact);
  };
}
