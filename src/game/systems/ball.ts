import type { ContentPack } from '../core/content.ts';
import type { Id } from '../core/ids.ts';
import { ballStop, countedObjectives, runningQuests } from '../core/quests.ts';
import type { GameState, Position } from '../core/state.ts';

type State = Readonly<GameState>;

/** The name that a jump uses for the ball of moss. No animal has it. */
export const BALL = 'ball';

export interface Ball {
  pos: Position;
  /** A jump at it counts now. */
  isQuarry: boolean;
  /** Jumps where it lies cost nothing: now they are asked for, or nobody sees yet what they cost. */
  isFree: boolean;
}
export type FindBall = (state: State) => Ball | undefined;

/** Finds the ball of moss with which a lesson plays, for as long as its quest is under way. */
export function createBall({
  quests: defs,
  sockets,
}: Pick<ContentPack, 'quests' | 'sockets'>): FindBall {
  const stops = new Map(sockets.map(({ id, zone, x, y }): [Id, Position] => [id, { zone, x, y }]));
  /** Many ask about the same moment. */
  let last: { quests: State['quests']; ball: Ball | undefined } | undefined;
  const find = (quests: State['quests']): Ball | undefined => {
    const task = runningQuests(quests, defs).find(({ def }) => def.ball);
    const pos = task && stops.get(ballStop(task.quest, task.def) ?? '');
    if (!pos) return undefined;
    const isQuarry = countedObjectives(task.quest, task.def).some(
      ({ proof }) => proof.kind === 'play' && proof.isJump,
    );
    const isShown = task.def.steps
      .slice(0, task.quest.stepIndex + 1)
      .some(({ teaches }) => teaches?.includes('needs'));
    return { pos, isQuarry, isFree: isQuarry || !isShown };
  };
  return ({ quests }) => {
    if (last?.quests !== quests) last = { quests, ball: find(quests) };
    return last.ball;
  };
}
