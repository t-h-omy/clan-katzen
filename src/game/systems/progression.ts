import type { Balance } from '../core/balance.ts';
import type { Id } from '../core/ids.ts';
import type { GameState, MemoryEntry, NpcState, Skill } from '../core/state.ts';
import { MAX_MEMORIES } from '../core/state.ts';
import type { Change } from './session.ts';

type State = Readonly<GameState>;
const clamp = (value: number): number => Math.min(100, Math.max(0, value));

/** How many thresholds a value has reached. A skill starts at level one, because its first is 0. */
export const reached = (value: number, thresholds: readonly number[]): number =>
  thresholds.filter((from) => value >= from).length;

/** Experience beyond the limit of the day is lost. */
export function gainXp(
  { player }: State,
  skill: Skill,
  amount: number,
  { progress }: Pick<Balance, 'progress'>,
): Change | undefined {
  const { xp: before, earnedToday } = player.skills[skill];
  const gained = Math.min(amount, progress.xpPerDay - earnedToday);
  if (gained <= 0) return undefined;
  const after = before + gained;
  const skills = { ...player.skills, [skill]: { xp: after, earnedToday: earnedToday + gained } };
  return {
    patch: { player: { ...player, skills } },
    facts: [{ type: 'xpGained', actor: 'player', payload: { skill, before, after } }],
  };
}

export function changeReputation(
  { player }: State,
  amount: number,
  cause: 'helped' | 'quest',
): Change | undefined {
  const { reputation: before } = player;
  const after = clamp(before + amount);
  if (after === before) return undefined;
  return {
    patch: { player: { ...player, reputation: after } },
    facts: [{ type: 'reputationChanged', actor: 'player', payload: { before, after, cause } }],
  };
}

/** What a day adds has a limit for each cat. The reward of a quest comes on top of it. */
export function changeBond(
  { npcs }: State,
  id: Id,
  amount: number,
  { progress }: Pick<Balance, 'progress'>,
  isReward = false,
): Change | undefined {
  const cat = npcs[id];
  if (cat?.relationship === undefined) return undefined;
  const { relationship: before, bondToday = 0 } = cat;
  const isLimited = amount > 0 && !isReward;
  const allowed = isLimited ? Math.min(amount, progress.bondPerDay - bondToday) : amount;
  const after = clamp(before + allowed);
  if (after === before) return undefined;
  const changed: NpcState = {
    ...cat,
    relationship: after,
    ...(isLimited && { bondToday: bondToday + after - before }),
  };
  return {
    patch: { npcs: { ...npcs, [id]: changed } },
    facts: [{ type: 'bondChanged', actor: 'player', payload: { npc: id, before, after } }],
  };
}

export const remember = (cat: NpcState, entry: MemoryEntry): NpcState => ({
  ...cat,
  memories: [...cat.memories, entry].slice(-MAX_MEMORIES),
});
