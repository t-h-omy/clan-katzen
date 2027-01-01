import type { ContentPack } from './content.ts';
import { idSequence } from './ids.ts';
import type { Id } from './ids.ts';
import type { Check, Report } from './shape.ts';
import {
  flag,
  integer,
  isRecord,
  list,
  literal,
  number,
  object,
  oneOf,
  point,
  position,
  text,
  vector,
} from './shape.ts';
import { MAX_TRAIL, PREY_KINDS, PREY_MODES, ZONE_IDS } from './state.ts';
import type {
  GameState,
  PlayerAction,
  Position,
  PreyActor,
  ScentState,
  TrailPoint,
} from './state.ts';

/** Nothing in the hunt waits for longer than a minute. */
const MAX_WAIT_STEPS = 1200;
/** The longest deed is a drink. */
const MAX_ACTION_STEPS = 40;

type Pounce = Extract<PlayerAction, { kind: 'pounce' }>;
type Drink = Extract<PlayerAction, { kind: 'drink' }>;
const pounce = object<Pounce>(
  {
    kind: literal('pounce'),
    id: text,
    startStep: integer(0),
    from: point,
    direction: vector,
    length: number(0, 5),
    outcome: oneOf<'caught' | 'missed'>(['caught', 'missed']),
  },
  'outcome',
);
const drink = object<Drink>({ kind: literal('drink'), startStep: integer(0) });
export const playerAction: Check<PlayerAction> = (value, path, report) => {
  const shape = isRecord(value) && value['kind'] === 'drink' ? drink : pounce;
  shape(value, path, report);
};
export const scent = object<ScentState>(
  { isOn: flag, step: integer(0), hasFound: literal(true) },
  'hasFound',
);
export const preyActor = object<PreyActor>(
  {
    id: text,
    kind: oneOf(PREY_KINDS),
    pos: position,
    facing: vector,
    mode: oneOf(PREY_MODES),
    untilStep: integer(0),
    path: list(point, 512),
    stops: integer(0),
    alert: number(0, 100),
    trail: list(
      object<TrailPoint>({ x: number(0, 96), y: number(0, 64), step: integer(0) }),
      MAX_TRAIL,
    ),
    quest: text,
  },
  'quest',
);

interface Relations {
  report: Report;
  /** Registers an ID that may exist only once. */
  instance: (path: string, id: Id) => void;
  inside: (path: string, pos: Position) => void;
}

/** Living prey stands where prey can live, and nothing waits for a moment that never comes. */
export function checkHunt(
  { player, world, tutorial }: GameState,
  { zones, quests }: Pick<ContentPack, 'zones' | 'quests'>,
  { report, instance, inside }: Relations,
): void {
  const { activeStep } = world;
  const soon = (path: string, step: number) => {
    if (step > activeStep + MAX_WAIT_STEPS) report(path, 'waits too long');
  };
  soon('player.scent', player.scent.step);
  if (player.scent.hasFound && !player.scent.isOn) report('player.scent', 'finds while it rests');
  soon('player.drinkAtStep', player.drinkAtStep);
  soon('tutorial.preyAtStep', tutorial.preyAtStep);
  if (new Set(player.species).size !== player.species.length) {
    report('player.species', 'listed twice');
  }

  const { action } = player;
  if (action) {
    const passed = activeStep - action.startStep;
    if (passed < 0 || passed > MAX_ACTION_STEPS) report('player.action', 'not at this moment');
    if (action.kind === 'pounce' && (idSequence(action.id) ?? Infinity) >= world.nextId) {
      report('player.action', `unallocated ID ${action.id}`);
    }
  }

  for (const zone of ZONE_IDS) {
    const { prey } = world.zones[zone];
    const isHome = (zones.find(({ id }) => id === zone)?.preyCap ?? 0) > 0;
    prey.forEach((animal, index) => {
      const path = `world.zones.${zone}.prey.${index}`;
      instance(path, animal.id);
      inside(path, animal.pos);
      if (animal.pos.zone !== zone) report(path, 'listed under another zone');
      if (!isHome) report(path, 'no prey lives here');
      if (animal.quest !== undefined && !quests.some(({ id }) => id === animal.quest)) {
        report(path, 'unknown quest');
      }
      soon(path, animal.untilStep);
      const isInOrder = animal.trail.every(
        ({ step }, at, trail) => step <= activeStep && step > (trail[at - 1]?.step ?? -1),
      );
      if (!isInOrder) report(path, 'trail out of order');
    });
  }
}
