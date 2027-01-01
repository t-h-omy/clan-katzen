import { tickAt } from '../../src/game/core/clock.ts';
import type { GameState } from '../../src/game/core/state.ts';
import { spotAt } from './den.ts';
import { sliceGame } from './game.ts';
import { walkingGame } from './walk.ts';

export type Game = ReturnType<typeof walkingGame>;

/** What the first lesson shows, in the order of its quest. */
export const PLACES = ['pile', 'healerDen', 'apprenticeDen'];
export const ACCEPT = { type: 'ChooseDialog', node: 'T01.naming', choice: 'accept' } as const;

/** Walks to a cat, which may itself still be on its way. */
export function goTo(game: Game, id: string): void {
  const cat = () => {
    const found = game.now().npcs[id];
    if (!found) throw new Error(`no cat ${id}`);
    return found.pos;
  };
  for (let tries = 0; tries < 20; tries += 1) {
    game.walkTo(cat(), 1.1);
    const { pos } = game.now().player;
    if (Math.hypot(pos.x - cat().x, pos.y - cat().y) <= 1.2) return;
  }
  throw new Error(`never met ${id}`);
}
/** Exactly onto the spot, because it may lie at the edge of what counts. */
export const visit = (game: Game, place: string): void => {
  game.walkTo(spotAt(place), 0.12);
};
/** Eighty moving steps, there and back. */
export const walkEnough = (game: Game): void => {
  game.walkTo({ x: 24, y: 28 });
  game.walkTo({ x: 24, y: 20 });
};

const STAGES = ['naming', 'home', 'report', 'over'] as const;
/**
 * The first lesson, played up to where its leader names the cat, the places are to be seen,
 * the mentor waits for the report, or all is done. The cat stands beside whoever speaks next.
 */
export function lessonAt(stage: (typeof STAGES)[number]): GameState {
  const game = walkingGame(sliceGame());
  const goesOn = (to: (typeof STAGES)[number]) => STAGES.indexOf(stage) >= STAGES.indexOf(to);
  walkEnough(game);
  goTo(game, 'leader');
  // By now the clan sits in its circle.
  game.wait(60);
  if (goesOn('home')) game.send(ACCEPT);
  if (goesOn('report')) {
    for (const place of PLACES) visit(game, place);
    goTo(game, 'birch');
    game.wait(20);
  }
  if (goesOn('over')) game.send({ type: 'Report', instance: 'T01' });
  return game.now();
}
/** The first lesson while its places are open, at this minute of the first day. */
export function homeAt(minute: number): GameState {
  const game = walkingGame(lessonAt('home'));
  game.wait(tickAt(1, minute) - game.now().tick);
  return game.now();
}
