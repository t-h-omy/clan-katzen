import { content } from '../../src/game/content/index.ts';
import { tickAt } from '../../src/game/core/clock.ts';
import type { GameState, Vec2 } from '../../src/game/core/state.ts';
import { createBall } from '../../src/game/systems/ball.ts';
import { spotAt } from './den.ts';
import { sliceGame } from './game.ts';
import { pounce } from './hunt.ts';
import { until, walkingGame } from './walk.ts';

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

/** The ball of moss with which the first lesson plays. */
export const findBall = createBall(content);
const PLAY = ['chase', 'stalk', 'pounce', 'naming'] as const;
type Play = (typeof PLAY)[number];
/** Runs into the ball of moss, sneaks after it and jumps at it, up to this step of the lesson. */
export function playBall(game: Game, upTo: Play = 'naming'): void {
  const isAt = (step: Play) => () =>
    (game.now().quests['T01']?.stepIndex ?? 0) >= Math.min(PLAY.indexOf(step), PLAY.indexOf(upTo));
  const ball = (): Vec2 => {
    const found = findBall(game.now());
    if (!found) throw new Error('no ball');
    return found.pos;
  };
  const run = () => {
    game.walkTo(ball());
  };
  until(isAt('stalk'), run, 10);
  if (isAt(upTo)()) return;
  game.press({ type: 'SetCrouch', on: true });
  until(isAt('pounce'), run, 10);
  game.press({ type: 'SetCrouch', on: false });
  const leap = () => {
    const to = ball();
    game.walkTo(to, 1.5);
    const { pos } = game.now().player;
    pounce(game, { x: to.x - pos.x, y: to.y - pos.y });
  };
  until(isAt('naming'), leap, 10);
}

const STAGES = [...PLAY, 'home', 'report', 'over'] as const;
/**
 * The first lesson, played up to where it asks to run, to sneak or to jump, its leader names
 * the cat, the places are to be seen, the mentor waits for the report, or all is done. From
 * the leader on the cat stands beside whoever speaks next.
 */
export function lessonAt(stage: (typeof STAGES)[number]): GameState {
  const game = walkingGame(sliceGame());
  const goesOn = (to: (typeof STAGES)[number]) => STAGES.indexOf(stage) >= STAGES.indexOf(to);
  const play = PLAY.find((step) => step === stage);
  playBall(game, play);
  if (!goesOn('naming')) return game.now();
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
