import { describe, expect, it } from 'vitest';
import { content } from '../../src/game/content/index.ts';
import { checkState } from '../../src/game/core/check-state.ts';
import type { ModalCommand } from '../../src/game/core/commands.ts';
import type { GameState } from '../../src/game/core/state.ts';
import { rulesForState, sliceGame } from '../fixtures/game.ts';
import type { Game } from '../fixtures/lesson.ts';
import { ACCEPT as accept, findBall, goTo, PLACES, playBall, visit } from '../fixtures/lesson.ts';
import { walkingGame } from '../fixtures/walk.ts';

const lesson = (game: Game) => {
  const quest = game.now().quests['T01'];
  if (!quest) throw new Error('no lesson');
  return quest;
};
const typesOf = (game: Game) => game.facts.map(({ type }) => type);

function namedGame(): Game {
  const game = walkingGame(sliceGame());
  goTo(game, 'leader');
  expect(game.send(accept).status).toBe('applied');
  return game;
}

describe('QUEST-02 the first lesson', () => {
  it('is played from the first step to the report', () => {
    const game = walkingGame(sliceGame());
    expect(lesson(game)).toMatchObject({ status: 'active', stepIndex: 0 });
    playBall(game);
    expect(lesson(game)).toMatchObject({
      stepIndex: 3,
      objectives: { chase: 3, stalk: 1000, pounce: 2, name: 0 },
    });

    goTo(game, 'leader');
    expect(game.send(accept).status).toBe('applied');
    expect(lesson(game)).toMatchObject({
      status: 'active',
      stepIndex: 4,
      choices: { 'T01.naming': 'accept' },
    });
    // One after another, in any order.
    for (const [index, id] of ['apprenticeDen', 'pile', 'healerDen'].entries()) {
      visit(game, id);
      const done = PLACES.filter((place) => lesson(game).objectives[place] === 1);
      expect(done).toHaveLength(index + 1);
    }
    expect(lesson(game)).toMatchObject({ status: 'ready', stepIndex: 4 });

    const { reputation, skills } = game.now().player;
    goTo(game, 'birch');
    expect(game.send({ type: 'Report', instance: 'T01' }).status).toBe('applied');
    const after = game.now();
    expect(after.quests['T01']?.status).toBe('completed');
    expect(after.tutorial.stage).toBe('T02');
    // The next one begins at once, and its guide sets off.
    expect(after.quests['T02']).toMatchObject({ status: 'active', stepIndex: 0 });
    expect(after.npcs['birch']?.binding).toEqual({ kind: 'companion', id: 'T02' });
    // GDD §12.2 gives a save and no points for this lesson.
    expect(after.player).toMatchObject({ reputation, skills });
    expect(typesOf(game).filter((type) => type === 'checkpointRequested')).toHaveLength(1);
    expect(game.facts.find(({ type }) => type === 'checkpointRequested')?.payload).toEqual({
      reason: 'tutorial',
    });
    expect(typesOf(game).filter((type) => type === 'objectiveMet')).toHaveLength(7);

    expect(game.send({ type: 'Report', instance: 'T01' }).status).toBe('rejected');
    expect(game.send(accept).status).toBe('rejected');
    expect(game.now().quests['T01']).toEqual(after.quests['T01']);
  });

  it('lets a cat that knows all of it go straight to the leader', () => {
    const game = walkingGame(sliceGame());
    expect(findBall(game.now())).toMatchObject({ isQuarry: false });
    goTo(game, 'leader');
    expect(game.send(accept).status).toBe('applied');
    const { objectives, stepIndex, choices } = lesson(game);
    expect(objectives).toMatchObject({ stalk: 0, pounce: 0, name: 1 });
    expect(stepIndex).toBe(4);
    // The question is answered. Nobody can take it back.
    expect(game.send({ ...accept, choice: 'later' }).status).toBe('rejected');
    expect(game.send(accept).status).toBe('rejected');
    expect(lesson(game).choices).toEqual(choices);
  });

  it('waits for a cat that hesitates', () => {
    const game = walkingGame(sliceGame());
    goTo(game, 'leader');
    const before = lesson(game);
    expect(game.send({ ...accept, choice: 'later' }).status).toBe('applied');
    expect(lesson(game)).toEqual(before);
    expect(game.send(accept).status).toBe('applied');
    expect(lesson(game).objectives['name']).toBe(1);
  });

  it('does not count the places before the leader has spoken', () => {
    const game = walkingGame(sliceGame());
    for (const id of PLACES) visit(game, id);
    expect(lesson(game)).toMatchObject({ status: 'active', objectives: { pile: 0, healerDen: 0 } });
    goTo(game, 'leader');
    game.send(accept);
    expect(lesson(game)).toMatchObject({ stepIndex: 4, objectives: { pile: 0, healerDen: 0 } });
    for (const id of PLACES) visit(game, id);
    expect(lesson(game).status).toBe('ready');
  });

  it('takes the name only from the leader and only in reach', () => {
    const game = walkingGame(sliceGame());
    game.wait(20);
    expect(game.send(accept).status).toBe('rejected');
    goTo(game, 'leader');
    expect(game.send({ ...accept, choice: 'never' }).status).toBe('rejected');
    expect(game.send({ ...accept, node: 'T01.named' }).status).toBe('rejected');
    // A decision cannot be passed over like an everyday line.
    expect(game.send({ type: 'Talk', npc: 'leader', node: 'T01.naming' }).status).toBe('rejected');
    expect(game.send({ type: 'Report', instance: 'T01' }).status).toBe('rejected');
    expect(lesson(game).choices).toEqual({});
  });

  it('keeps the mentor at home until the report, whatever the day brings', () => {
    const game = namedGame();
    expect(game.now().npcs['birch']?.binding).toEqual({ kind: 'quest', id: 'T01' });
    // Seven hours pass, with the first hunt and the common meal.
    game.wait(7 * 750);
    const { npcs, schedule } = game.now();
    expect(schedule.departures.map(({ npc }) => npc)).not.toContain('birch');
    expect(npcs['birch']?.pos.zone).toBe('camp');
  });

  it('goes on after loading at every point of the way', () => {
    const whole = walkingGame(sliceGame());
    let parts = walkingGame(sliceGame());
    const both = (play: (game: Game) => void) => {
      play(whole);
      play(parts);
      const saved = JSON.parse(JSON.stringify(parts.now())) as GameState;
      expect(checkState(structuredClone(saved), rulesForState)).toMatchObject({ ok: true });
      parts = walkingGame(saved);
      expect(parts.now()).toEqual(whole.now());
    };
    const send = (command: ModalCommand) => (game: Game) => {
      expect(game.send(command).status).toBe('applied');
    };
    const meet = (id: string) => (game: Game) => {
      goTo(game, id);
    };
    for (const step of ['stalk', 'pounce', 'naming'] as const) {
      both((game) => {
        playBall(game, step);
      });
    }
    both(meet('leader'));
    both(send(accept));
    for (const id of PLACES) {
      both((game) => {
        visit(game, id);
      });
    }
    both(meet('birch'));
    both(send({ type: 'Report', instance: 'T01' }));
    expect(whole.now().quests['T01']?.status).toBe('completed');
  });
});

describe('talks in the running game', () => {
  it('everyone has something to say, before and after the ceremony', () => {
    const game = walkingGame(sliceGame());
    const heard = new Set<string>();
    const listen = (id: string) => {
      const { player } = game.now();
      expect(player.pos.zone).toBe('camp');
      goTo(game, id);
      const node = content.dialogs.find(
        ({ speaker, id: node }) =>
          speaker === id && game.send({ type: 'Talk', npc: id, node }).status === 'applied',
      );
      if (node) heard.add(node.id);
    };
    for (const { id } of content.npcs) if (id !== 'leader') listen(id);
    expect(heard.size).toBe(15);
    goTo(game, 'leader');
    game.send(accept);
    for (const { id } of content.npcs) listen(id);
    expect(heard.size).toBe(31);
    const { npcs } = game.now();
    for (const { talksToday, bondToday } of Object.values(npcs)) {
      expect(talksToday).toBe(2);
      expect(bondToday).toBe(1);
    }
  });
});
