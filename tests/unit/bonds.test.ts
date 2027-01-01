import { describe, expect, it } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import { checkState } from '../../src/game/core/check-state.ts';
import type { DomainFact } from '../../src/game/core/commands.ts';
import { reached } from '../../src/game/core/levels.ts';
import type { GameState, NpcState } from '../../src/game/core/state.ts';
import { MAX_MEMORIES } from '../../src/game/core/state.ts';
import { createAchievements, GUARDED } from '../../src/game/systems/achievements.ts';
import { createBonds } from '../../src/game/systems/bonds.ts';
import { maxStamina } from '../../src/game/systems/motion.ts';
import { changeBond, changeReputation, gainXp } from '../../src/game/systems/progression.ts';
import { factOf } from '../fixtures/facts.ts';
import { rulesForState, sliceGame } from '../fixtures/game.ts';

const { progress } = balance;
const cat = ({ npcs }: GameState, id: string): NpcState => {
  const found = npcs[id];
  if (!found) throw new Error(`no cat ${id}`);
  return found;
};
const problemsOf = (state: GameState) => {
  const checked = checkState(structuredClone(state), rulesForState);
  return checked.ok ? [] : checked.problems;
};

describe('QUEST-01 progress of the player', () => {
  it('stops experience at thirty-five a day for each skill', () => {
    const state = sliceGame();
    state.player.skills.hunt = { xp: 34, earnedToday: 34 };
    const change = gainXp(state, 'hunt', 5, balance);
    expect(change?.patch?.player?.skills.hunt).toEqual({ xp: 35, earnedToday: 35 });
    expect(change?.facts).toEqual([
      { type: 'xpGained', actor: 'player', payload: { skill: 'hunt', before: 34, after: 35 } },
    ]);
    const full = { ...state, ...change?.patch };
    expect(gainXp(full, 'hunt', 1, balance)).toBeUndefined();
    // Another skill has its own limit.
    expect(gainXp(full, 'woods', 6, balance)?.patch?.player?.skills.woods.earnedToday).toBe(6);
  });

  it('reaches the next level at its threshold, not one point earlier', () => {
    const levels = [39, 40, 99, 100, 189, 190, 309, 310].map((xp) =>
      reached(xp, progress.xpLevels),
    );
    expect(progress.xpLevels[0]).toBe(0);
    expect(levels[0]).toBe(1);
    expect(levels[1]).toBe(2);
    for (const [index, from] of progress.xpLevels.entries()) {
      expect(reached(from, progress.xpLevels)).toBe(index + 1);
      if (from > 0) expect(reached(from - 1, progress.xpLevels)).toBe(index);
    }
    expect(reached(9999, progress.xpLevels)).toBe(progress.xpLevels.length);
    const { player } = sliceGame();
    player.skills.combat.xp = 39;
    expect(maxStamina(player, balance)).toBe(balance.needs.maxStamina);
    player.skills.combat.xp = 40;
    expect(maxStamina(player, balance)).toBe(
      balance.needs.maxStamina + balance.needs.staminaPerCombatLevel,
    );
  });

  it.each([
    [29, 1, 30],
    [54, 1, 55],
    [79, 1, 80],
    [98, 5, 100],
    [2, -5, 0],
  ])('moves reputation from %i by %i to %i', (before, amount, after) => {
    const state = sliceGame();
    state.player.reputation = before;
    const change = changeReputation(state, amount, 'quest');
    expect(change?.patch?.player?.reputation).toBe(after);
    expect(change?.facts?.[0]?.payload).toEqual({ before, after, cause: 'quest' });
  });

  it.each([
    [100, 1],
    [0, -1],
  ])('keeps reputation %i when nothing is left to change', (value, amount) => {
    const state = sliceGame();
    state.player.reputation = value;
    expect(changeReputation(state, amount, 'quest')).toBeUndefined();
  });
});

describe('NPC-03 bonds', () => {
  const bonds = createBonds(balance);
  const play = (state: GameState, fact: DomainFact) => {
    const before = structuredClone(state);
    const change = bonds(state, fact);
    expect(state).toEqual(before);
    return { state: { ...state, ...change?.patch } as GameState, facts: change?.facts ?? [] };
  };
  const talk = (state: GameState, npcId: string, actor?: string) =>
    play(state, factOf(state, 'npcTalked', { npcId, nodeId: 'x' }, actor));
  const feed = (state: GameState, destination: string, actor?: string) =>
    play(
      state,
      factOf(
        state,
        'handedOver',
        { itemId: 'prey/1', portions: 1, source: 'player', destination },
        actor,
      ),
    );

  it('starts with the mentor, the leader and the healer as closest', () => {
    const { npcs } = sliceGame();
    const bondsOf = Object.values(npcs).map(({ id, relationship }) => [id, relationship]);
    const { closeBonds, startBond } = progress;
    expect(Object.fromEntries(bondsOf)).toMatchObject({
      birch: closeBonds.mentor,
      leader: closeBonds.leader,
      healer: closeBonds.healer,
      reed: startBond,
      kit1: startBond,
    });
    expect(bondsOf.filter(([, value]) => value !== startBond)).toHaveLength(3);
  });

  it('adds one, four and three for a talk, help and a patrol, but never more than eight', () => {
    let state = sliceGame();
    const start = cat(state, 'reed').relationship ?? 0;
    ({ state } = talk(state, 'reed'));
    ({ state } = feed(state, 'reed'));
    expect(cat(state, 'reed')).toMatchObject({ relationship: start + 5, bondToday: 5 });
    state = { ...state, ...changeBond(state, 'reed', 3, balance)?.patch };
    expect(cat(state, 'reed')).toMatchObject({ relationship: start + 8, bondToday: 8 });
    expect(changeBond(state, 'reed', 3, balance)).toBeUndefined();
    ({ state } = feed(state, 'reed'));
    expect(cat(state, 'reed').relationship).toBe(start + 8);
    // A milestone of the story is not part of the day.
    const change = changeBond(state, 'reed', 5, balance, true);
    expect(change?.patch?.npcs?.['reed']).toMatchObject({ relationship: start + 13, bondToday: 8 });
    // Another cat has its own limit.
    expect(cat(talk(state, 'fern').state, 'fern').bondToday).toBe(1);
  });

  it('counts the first talk of a day and lets every further one pass', () => {
    let state = sliceGame();
    const start = cat(state, 'fern').relationship ?? 0;
    const first = talk(state, 'fern');
    expect(first.facts.map(({ type }) => type)).toEqual(['bondChanged']);
    ({ state } = first);
    for (let again = 0; again < 4; again += 1) {
      const next = talk(state, 'fern');
      expect(next.facts).toEqual([]);
      ({ state } = next);
    }
    expect(cat(state, 'fern')).toMatchObject({ relationship: start + 1, talksToday: 5 });
    expect(problemsOf(state)).toEqual([]);
  });

  it('raises the reputation twice a day at most, whoever is helped', () => {
    let state = sliceGame();
    const start = state.player.reputation;
    for (const id of ['reed', 'fern', 'ash', 'reed']) ({ state } = feed(state, id));
    expect(state.player.reputation).toBe(start + 2);
    expect(state.schedule.daily.helped).toBe(2);
    expect(problemsOf(state)).toEqual([]);
  });

  it('does not count help that a full reputation cannot reward', () => {
    let state = sliceGame();
    state.player.reputation = 100;
    ({ state } = feed(state, 'reed'));
    expect(state.schedule.daily.helped).toBe(0);
  });

  it('remembers a meal, and the thirteenth memory replaces the oldest', () => {
    let state = sliceGame();
    for (let count = 0; count < MAX_MEMORIES + 1; count += 1) ({ state } = feed(state, 'reed'));
    const { memories } = cat(state, 'reed');
    expect(memories).toHaveLength(12);
    const numbers = memories.map(({ eventId }) => Number(eventId.split('/')[1]));
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
    expect(numbers[0]).toBe((numbers.at(-1) ?? 0) - 11);
    expect(memories[0]).toMatchObject({ day: 1, result: 'fed' });
    expect(problemsOf(state)).toEqual([]);
  });

  it('ignores the deeds of others, unknown cats and prey for the pile', () => {
    const state = sliceGame();
    expect(talk(state, 'reed', 'fern').state).toEqual(state);
    expect(feed(state, 'reed', 'fern').state).toEqual(state);
    expect(talk(state, 'nobody').state).toEqual(state);
    expect(feed(state, 'pile').state).toEqual(state);
  });

  it('keeps a bond between 0 and 100', () => {
    const state = sliceGame();
    cat(state, 'reed').relationship = 98;
    const change = changeBond(state, 'reed', 4, balance);
    expect(change?.patch?.npcs?.['reed']).toMatchObject({ relationship: 100, bondToday: 2 });
    cat(state, 'reed').relationship = 3;
    const worse = changeBond(state, 'reed', -5, balance);
    expect(worse?.patch?.npcs?.['reed']).toMatchObject({ relationship: 0, bondToday: 0 });
    expect(changeBond(state, 'nobody', 4, balance)).toBeUndefined();
  });
});

describe('HIST-01 achievements', () => {
  const rule = createAchievements(content.achievements);
  const walk = (state: GameState) => factOf(state, 'moved', { distance: 0.2 });
  const caughtBy = (state: GameState, actor: string) =>
    factOf(state, 'preyCaught', { preyId: 'a', itemId: 'b', kind: 'mouse', portions: 1 }, actor);
  const earned = (state: GameState, fact: DomainFact) => {
    const change = rule(state, fact);
    const next = { ...state, ...change?.patch };
    expect(problemsOf(structuredClone(next))).toEqual([]);
    return {
      next,
      ids: (change?.facts ?? []).map(({ payload }) => (payload as { id: string }).id),
    };
  };

  it('knows a rule for each and refuses one without', () => {
    expect(content.achievements.map(({ id }) => id)).toEqual(['A01', 'A05']);
    const [first] = content.achievements;
    if (!first) throw new Error('no achievement');
    expect(() => createAchievements([{ ...first, id: 'A99' }])).toThrow('A99');
  });

  it('A05 is already true at the start and comes once', () => {
    const state = sliceGame();
    const { next, ids } = earned(state, walk(state));
    expect(ids).toEqual(['A05']);
    expect(next.chronicle.achievements).toEqual([{ id: 'A05', day: 1 }]);
    expect(rule(next, walk(next))).toBeUndefined();
    // Losing the borders later does not take it away.
    for (const marker of Object.values(next.markers)) marker.freshness = 0;
    expect(rule(next, walk(next))).toBeUndefined();
  });

  it('A05 needs all nine at seventy-five at the same time', () => {
    const state = sliceGame();
    const markers = Object.values(state.markers);
    expect(markers).toHaveLength(9);
    for (const marker of markers) marker.freshness = GUARDED;
    const [last] = markers;
    if (!last) throw new Error('no marker');
    last.freshness = GUARDED - 1;
    expect(rule(state, walk(state))).toBeUndefined();
    last.freshness = GUARDED;
    expect(earned(state, walk(state)).ids).toEqual(['A05']);
  });

  it('A05 is not earned without any border', () => {
    const state = sliceGame();
    state.markers = {};
    expect(rule(state, walk(state))).toBeUndefined();
  });

  it('A01 comes with the first prey that the player catches', () => {
    const state = sliceGame();
    state.chronicle.achievements = [{ id: 'A05', day: 1 }];
    expect(rule(state, walk(state))).toBeUndefined();
    expect(rule(state, caughtBy(state, 'reed'))).toBeUndefined();
    const { next, ids } = earned(state, caughtBy(state, 'player'));
    expect(ids).toEqual(['A01']);
    expect(next.chronicle.achievements.map(({ id }) => id)).toEqual(['A05', 'A01']);
    expect(rule(next, caughtBy(next, 'player'))).toBeUndefined();
  });

  it('two at once are both kept, each with its own news', () => {
    const state = sliceGame();
    expect(earned(state, caughtBy(state, 'player')).ids).toEqual(['A01', 'A05']);
  });
});
