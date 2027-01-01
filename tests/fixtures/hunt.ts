import { content } from '../../src/game/content/index.ts';
import type { Id } from '../../src/game/core/ids.ts';
import type { GameState, Position, PreyActor, Vec2 } from '../../src/game/core/state.ts';
import { bindCats } from '../../src/game/systems/quests.ts';
import { finishTraining, sliceGame } from './game.ts';
import type { walkingGame } from './walk.ts';

type Game = ReturnType<typeof walkingGame>;

/** A fixed point of the map. */
export function pointOf(id: Id): Position {
  const place = [...content.sockets, ...content.pois].find((one) => one.id === id);
  if (!place) throw new Error(`no point ${id}`);
  return { zone: place.zone, x: place.x, y: place.y };
}

/**
 * The second or third lesson at one of its steps, as if everything before had been done on
 * the way. The player stands at this point, and the mentor where the step wants it.
 */
export function lessonStep(lesson: 'T02' | 'T03', step: Id, at = 'lessonStart'): GameState {
  const state = sliceGame();
  finishTraining(state, lesson);
  const def = content.quests.find(({ id }) => id === lesson);
  const quest = state.quests[lesson];
  const birch = state.npcs['birch'];
  const index = def?.steps.findIndex(({ id }) => id === step) ?? -1;
  const now = def?.steps[index];
  if (!def || !quest || !now || !birch) throw new Error(`no step ${step}`);
  quest.stepIndex = index;
  for (const { objectives } of def.steps.slice(0, index)) {
    for (const { id, target, isOptional } of objectives) {
      if (!isOptional) quest.objectives[id] = target;
    }
  }
  state.npcs = bindCats(state.npcs, state.quests, content.quests);
  const station = now.stations?.['birch'];
  if (station !== undefined) Object.assign(state.npcs['birch'] ?? {}, { pos: pointOf(station) });
  state.player.pos = pointOf(at);
  state.world.zones[state.player.pos.zone].visited = true;
  return state;
}

/** A mouse of the second lesson that sits still at this point. */
export function mouseAt({ x, y }: Vec2, changes: Partial<PreyActor> = {}): PreyActor {
  return {
    id: 'animal/1',
    kind: 'mouse',
    pos: { zone: 'sand', x, y },
    facing: { x: 0, y: 1 },
    mode: 'forage',
    untilStep: 1_000_000,
    path: [],
    stops: 0,
    alert: 0,
    trail: [],
    quest: 'T02',
    ...changes,
  };
}

const apart = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
/** Before the first catch. The cat looks at a mouse that sits so many tiles in the west. */
export function hunting(
  distance: number,
  change: (state: GameState) => void = () => undefined,
): GameState {
  const state = lessonStep('T02', 'hunt');
  const { x, y } = pointOf('lessonStart');
  state.player.facing = { x: -1, y: 0 };
  const untilStep = state.world.activeStep + 100;
  state.world.zones.sand.prey = [mouseAt({ x: x - distance, y }, { untilStep })];
  change(state);
  return state;
}

/** The living prey in the zone of the player. */
export const preyOf = ({ player, world }: GameState): readonly PreyActor[] =>
  world.zones[player.pos.zone].prey;

/** Sneaks up to the nearest animal until it is this close, and stays where it is. */
export function stalk(game: Game, within: number): PreyActor {
  game.press({ type: 'SetCrouch', on: true });
  for (let left = 2000; left > 0; left -= 1) {
    const { pos } = game.now().player;
    const [animal] = [...preyOf(game.now())].sort((a, b) => apart(a.pos, pos) - apart(b.pos, pos));
    if (animal && animal.mode !== 'flee' && apart(animal.pos, pos) <= within) {
      game.press({ type: 'SetCrouch', on: false });
      game.steer({ x: 0, y: 0 });
      return animal;
    }
    const isCalm = animal && animal.mode !== 'flee';
    game.steer(isCalm ? { x: animal.pos.x - pos.x, y: animal.pos.y - pos.y } : { x: 0, y: 0 });
    game.step();
  }
  throw new Error('the prey was never in reach');
}

/** One jump in this direction, up to the moment in which the paws answer again. */
export function pounce(game: Game, direction: Vec2): void {
  game.press({ type: 'AttackOrPounce', direction });
  game.step();
  for (let left = 20; left > 0 && game.now().player.action; left -= 1) game.step();
}

/** Hunts like somebody who knows how, until something has been caught. */
export function hunt(game: Game): void {
  const before = game.of('preyCaught').length;
  for (let tries = 0; tries < 10; tries += 1) {
    const animal = stalk(game, 2);
    const { pos } = game.now().player;
    pounce(game, { x: animal.pos.x - pos.x, y: animal.pos.y - pos.y });
    if (game.of('preyCaught').length > before) return;
    game.wait(40);
  }
  throw new Error('nothing was caught');
}
