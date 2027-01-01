import type { ModalCommand } from '../../src/game/core/commands.ts';
import type { Id } from '../../src/game/core/ids.ts';
import type { GameState, QuestInstance } from '../../src/game/core/state.ts';
import { sliceGame } from './game.ts';
import { hunt, pointOf } from './hunt.ts';
import type { Game } from './lesson.ts';
import { ACCEPT, goTo, PLACES, visit, walkEnough } from './lesson.ts';
import { walkingGame } from './walk.ts';

/** GDD §6.7 names those who eat first. */
export const PRIORITY = ['kit1', 'kit2', 'queen', 'elder1', 'elder2'];

export function questOf(state: Readonly<GameState>, id: Id): QuestInstance {
  const quest = state.quests[id];
  if (!quest) throw new Error(`no quest ${id}`);
  return quest;
}
const decide = (game: Game, command: ModalCommand) => {
  const { status } = game.send(command);
  if (status !== 'applied') throw new Error(`${command.type}: ${status}`);
};
const until = (game: Game, isDone: (state: Readonly<GameState>) => boolean) => {
  for (let left = 1200; !isDone(game.now()); left -= 1) {
    if (left === 0) throw new Error('waited in vain');
    game.wait(1);
  }
};
const report = (game: Game, instance: Id) => {
  goTo(game, 'birch');
  decide(game, { type: 'Report', instance });
};

/** Lays everything from the bag onto the pile. */
export function giveAll(game: Game): void {
  visit(game, 'pile');
  decide(game, { type: 'DepositPrey', items: game.now().player.prey.map(({ id }) => id) });
}
/** One of those who eat first, a hungry one if there is any. */
export function guestOf({ schedule }: Readonly<GameState>): Id {
  const hungry = PRIORITY.find((id) => schedule.needs[id]?.meal === undefined);
  return hungry ?? 'kit1';
}

/** The first day, one leg after the other, played as the lessons ask for it. */
export const LEGS = {
  first(game: Game) {
    walkEnough(game);
    goTo(game, 'leader');
    decide(game, ACCEPT);
    for (const place of PLACES) visit(game, place);
    report(game, 'T01');
  },
  way(game: Game) {
    game.leaveFor('sand');
    until(game, (state) => questOf(state, 'T02').stepIndex > 0);
  },
  scent(game: Game) {
    // Where the cat comes in, there is nothing to smell yet.
    game.walkTo(pointOf('lessonStart'));
    game.press({ type: 'ToggleScent' });
    until(game, (state) => questOf(state, 'T02').stepIndex > 1);
  },
  sneak(game: Game) {
    const { x, y } = pointOf('lessonStart');
    game.press({ type: 'SetCrouch', on: true });
    game.walkTo({ x: x + 4.5, y });
    game.press({ type: 'SetCrouch', on: false });
    game.wait(1);
  },
  hunt,
  report(game: Game) {
    report(game, 'T02');
  },
  home(game: Game) {
    game.leaveFor('camp');
    until(game, (state) => questOf(state, 'T03').stepIndex > 0);
  },
  give: giveAll,
  feed(game: Game) {
    const guest = guestOf(game.now());
    goTo(game, guest);
    decide(game, { type: 'ChooseDialog', node: `T03.${guest}`, choice: 'offer' });
  },
  eat(game: Game) {
    visit(game, 'pile');
    const [piece] = game.now().freshKill;
    decide(game, { type: 'EatPortion', item: piece?.id ?? '', confirmed: true });
  },
  drink(game: Game) {
    visit(game, 'water');
    game.press({ type: 'Drink' });
    game.wait(41);
  },
  talk(game: Game) {
    goTo(game, 'birch');
    decide(game, { type: 'Talk', npc: 'birch', node: 'T03.talk' });
  },
  evening(game: Game) {
    visit(game, 'apprenticeDen');
    decide(game, { type: 'Sleep', mode: 'evening' });
  },
  night(game: Game) {
    decide(game, { type: 'Sleep', mode: 'night' });
  },
} satisfies Record<string, (game: Game) => void>;
export type Leg = keyof typeof LEGS;
const ORDER = Object.keys(LEGS) as Leg[];

/** A game that has been played up to this leg, which is not begun yet. */
export function before(leg: Leg, initial: GameState = sliceGame()): Game {
  const game = walkingGame(initial);
  for (const name of ORDER.slice(0, ORDER.indexOf(leg))) LEGS[name](game);
  return game;
}
/** Goes on from here to the end of this leg. */
export function play(game: Game, from: Leg, to: Leg = 'night'): void {
  for (const name of ORDER.slice(ORDER.indexOf(from), ORDER.indexOf(to) + 1)) LEGS[name](game);
}
/** The day once more, but every leg begins with loading the save of the one before. */
export function playInLegs(initial: GameState): GameState {
  let state = initial;
  for (const name of ORDER) {
    const game = walkingGame(JSON.parse(JSON.stringify(state)) as GameState);
    LEGS[name](game);
    state = game.now();
  }
  return state;
}
