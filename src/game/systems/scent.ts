import type { Balance } from '../core/balance.ts';
import { quantize, STEP_MS } from '../core/clock.ts';
import type { HerbSpotDef } from '../core/content.ts';
import type { Id } from '../core/ids.ts';
import { reached } from '../core/levels.ts';
import type { GameState, TrailPoint, Vec2 } from '../core/state.ts';
import { inOrder } from './compose.ts';
import type { Phase, StepInput } from './session.ts';

type State = Readonly<GameState>;

/** Everything farther away has a direction, but no exact place. */
const CLOSE = 5;
/** The freshest part of a distant trail stays hidden for the same reason. */
const FAINT_STEPS = 2000 / STEP_MS;
const MAX_SMELLS = 3;
const MAX_POINTS = 8;

/** Something that the player smells. */
export interface Smell {
  id: Id;
  kind: 'prey' | 'herb';
  /** Unit vector from the player. */
  direction: Vec2;
  isClose: boolean;
  /** Where it has been, oldest first. Nothing that stands still leaves one. */
  trail: readonly TrailPoint[];
}
export interface Scent {
  phase: Phase;
  /** The nearest sources, also behind bushes. Empty while the player does not smell. */
  smells: (state: State) => Smell[];
  /** False while the nose needs its rest. */
  isReady: (state: State) => boolean;
}

/** So many points if there are enough, evenly over the whole trail, always with the freshest. */
export function spread(trail: readonly TrailPoint[], max: number): readonly TrailPoint[] {
  const { length } = trail;
  const count = Math.min(max, length);
  const kept = new Set(
    Array.from({ length: count }, (_, place) => length - 1 - Math.floor((place * length) / count)),
  );
  return trail.filter((_, index) => kept.has(index));
}

/** Follows the nose for a few seconds. Costs nothing but a little speed. */
export function createScent(
  { hunt: { scent }, weather, progress }: Balance,
  ripeHerbs: (state: State) => readonly HerbSpotDef[],
): Scent {
  const isReady: Scent['isReady'] = ({ player, world }) =>
    player.scent.isOn || world.activeStep >= player.scent.step;

  const smells: Scent['smells'] = (state) => {
    const { player, world } = state;
    if (!player.scent.isOn) return [];
    const { pos, skills } = player;
    const { scentRadius, trail: lasting } = weather[state.weather];
    const level = reached(skills.woods.xp, progress.xpLevels);
    const radius = (scent.radius + scent.radiusPerLevel * (level - 1)) * scentRadius;
    const oldest = world.activeStep - (scent.trailMs * lasting) / STEP_MS;

    const sources = [
      ...world.zones[pos.zone].prey.map(({ id, pos: { x, y }, trail }) => ({
        id,
        kind: 'prey' as const,
        x,
        y,
        trail,
      })),
      ...ripeHerbs(state).map(({ id, x, y }) => ({ id, kind: 'herb' as const, x, y, trail: [] })),
    ];
    return sources
      .map((source) => {
        const [dx, dy] = [source.x - pos.x, source.y - pos.y];
        return { ...source, dx, dy, distance: Math.sqrt(dx * dx + dy * dy) };
      })
      .filter(({ distance }) => distance <= radius)
      .sort((a, b) => a.distance - b.distance || (a.id < b.id ? -1 : 1))
      .slice(0, MAX_SMELLS)
      .map(({ id, kind, dx, dy, distance, trail }): Smell => {
        const isClose = distance <= CLOSE;
        const newest = world.activeStep - (isClose ? 0 : FAINT_STEPS);
        const known = trail.filter(({ step }) => step > oldest && step <= newest);
        return {
          id,
          kind,
          direction:
            distance > 0
              ? { x: quantize(dx / distance), y: quantize(dy / distance) }
              : player.facing,
          isClose,
          trail: spread(known, MAX_POINTS),
        };
      });
  };

  const toggle: Phase = (state, { commands }) => {
    const { player, world } = state;
    const { isOn, step } = player.scent;
    const now = world.activeStep;
    const isAsked = commands.filter(({ type }) => type === 'ToggleScent').length % 2 === 1;
    const isTired = isOn && now >= step;
    if (!isTired && (!isAsked || !isReady(state))) return undefined;
    const on = !isOn;
    const until = now + (on ? scent.activeMs : scent.cooldownMs) / STEP_MS;
    return {
      patch: { player: { ...player, scent: { isOn: on, step: until } } },
      facts: [{ type: 'scentChanged', actor: 'player', payload: { on } }],
    };
  };
  /** Once for as long as it works, no matter how much there is. */
  const find: Phase = (state) => {
    const { player } = state;
    if (!player.scent.isOn || player.scent.hasFound) return undefined;
    const [nearest] = smells(state);
    if (!nearest) return undefined;
    return {
      patch: { player: { ...player, scent: { ...player.scent, hasFound: true } } },
      facts: [{ type: 'smelled', actor: 'player', payload: { source: nearest.id } }],
    };
  };

  return { isReady, smells, phase: inOrder<StepInput>(toggle, find) };
}
