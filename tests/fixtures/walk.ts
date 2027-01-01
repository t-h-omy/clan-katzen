import { gameRules, world } from '../../src/app/rules.ts';
import { balance } from '../../src/game/balance/config.ts';
import { checkState } from '../../src/game/core/check-state.ts';
import type {
  Command,
  DomainFact,
  FactType,
  ModalCommand,
  Outcome,
} from '../../src/game/core/commands.ts';
import type { GameState, Vec2, ZoneId } from '../../src/game/core/state.ts';
import { createSession } from '../../src/game/systems/session.ts';
import { findPath } from '../../src/game/world/path.ts';
import { exitOf } from '../../src/game/world/portals.ts';
import { rulesForState } from './game.ts';

const apart = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** Repeats a step until something has happened. Whatever goes wrong, no test waits for ever. */
export function until(isDone: () => boolean, step: () => void, most = 1000): void {
  for (let left = most; !isDone(); left -= 1) {
    if (left === 0) throw new Error(`nothing has come of it after ${String(most)} steps`);
    step();
  }
}

/** The running game without a screen: it is walked, spoken to and saved like the real one. */
export function walkingGame(initial: GameState) {
  const session = createSession(initial, gameRules, 1);
  let seq = 0;
  const facts: DomainFact[] = [];
  const now = () => session.snapshot();

  const step = () => {
    const frame = session.step();
    facts.push(...frame.facts);
    return frame.state;
  };
  /** For the next step. */
  const press = (command: Command) => {
    const at = session.view().dead ? 0 : now().world.activeStep;
    return session.enqueue({ generation: 1, step: at, seq: (seq += 1), command });
  };
  const steer = (vector: Vec2) => press({ type: 'MoveInput', vector });
  /** Stands still for so many steps. */
  const wait = (steps: number) => {
    steer({ x: 0, y: 0 });
    for (let count = 0; count < steps; count += 1) step();
  };
  /** Walks on real ground until the cat is this close to the point, or in another zone. */
  const walkTo = (goal: Vec2, within = 0.3) => {
    const { zone, ...from } = now().player.pos;
    const grid = world.grids[zone];
    const path = findPath(grid, from, goal, balance.movement.radius)?.points;
    if (!path) throw new Error(`no way to ${goal.x}, ${goal.y}`);
    path.push(goal);
    for (let left = 2000; left > 0; left -= 1) {
      const { pos } = now().player;
      if (pos.zone !== zone || apart(pos, goal) <= within) {
        steer({ x: 0, y: 0 });
        return;
      }
      while (path.length > 1 && apart(pos, path[0] as Vec2) < 0.2) path.shift();
      const [next = goal] = path;
      steer({ x: next.x - pos.x, y: next.y - pos.y });
      step();
    }
    throw new Error(`did not arrive at ${goal.x}, ${goal.y}`);
  };
  return {
    session,
    facts,
    now,
    press,
    steer,
    step,
    wait,
    walkTo,
    /** Through the passage into the zone behind it. */
    leaveFor(zone: ZoneId) {
      const here = now().player.pos.zone;
      const portal = world.portals.find(
        (one) => one.zone === here && world.portals.find(({ id }) => id === one.to)?.zone === zone,
      );
      if (!portal) throw new Error(`no passage from ${here} to ${zone}`);
      walkTo(exitOf(portal, world.grids[here]), 0);
      if (now().player.pos.zone !== zone) throw new Error(`never came to ${zone}`);
    },
    of: <K extends FactType>(type: K) =>
      facts.filter((fact): fact is Extract<DomainFact, { type: K }> => fact.type === type),
    /** A decision on a panel. The game must be sound afterwards. */
    send(command: ModalCommand): Outcome {
      const lease = `talk/${(seq += 1)}`;
      session.setLease({ type: 'acquire', owner: lease, reason: 'dialog' });
      const outcome = session.transact({
        generation: 1,
        lease,
        expectedRevision: session.revision,
        seq: (seq += 1),
        command,
      });
      session.setLease({ type: 'release', owner: lease });
      if (outcome.status === 'applied') facts.push(...outcome.facts);
      const checked = checkState(now(), rulesForState);
      if (!checked.ok) throw new Error(checked.problems.join('\n'));
      return outcome;
    },
  };
}
