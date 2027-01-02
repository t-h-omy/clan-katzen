import { arrivalOf } from '../game/ai/prey.ts';
import type { Balance } from '../game/core/balance.ts';
import type { ContentPack, Feature, Objective, QuestDef, Step } from '../game/core/content.ts';
import { FEATURES, PILE, WATER } from '../game/core/content.ts';
import type { Id } from '../game/core/ids.ts';
import { ballStop, openObjectives, REPORT, runningQuests } from '../game/core/quests.ts';
import { isOpenZone } from '../game/core/tracking.ts';
import type {
  GameState,
  Position,
  PreyKind,
  QuestInstance,
  Vec2,
  ZoneId,
} from '../game/core/state.ts';
import { createBall } from '../game/systems/ball.ts';
import { oldestFresh } from '../game/systems/food-items.ts';
import { supplyOf } from '../game/systems/lesson-prey.ts';
import { sleepingPlace } from '../game/systems/rest.ts';
import type { Grid } from '../game/world/grid.ts';
import { tileAt } from '../game/world/grid.ts';
import { findPath, isLineClear } from '../game/world/path.ts';
import { exitOf } from '../game/world/portals.ts';
import { standsAt } from '../game/world/validate-maps.ts';
import type { World } from '../game/world/world.ts';
import type { Lead, Quarry as Caught } from '../ui/game/port.ts';

type State = Readonly<GameState>;

/** The next steps on the way to something. */
export interface Way {
  /** Passages still ahead. */
  way: readonly Id[];
  /** Zone behind the first of them. */
  via: ZoneId | undefined;
  /** Where to go in this zone. */
  waypoint: Vec2 | undefined;
}
/** How to walk to a spot in the same zone. */
export interface Course {
  /** The spot itself, or the last point in front of the first bend. */
  next: Vec2;
  /** The whole way in tiles. */
  tiles: number;
}
/** Something to do for a quest, and the place or the cat to go to for it. */
export interface Aim {
  objective: Id;
  lead: Lead;
  /** The cat with whom the quest goes on, even if the arrow leads elsewhere. */
  cat?: Id;
}
/** The prey of a lesson, as somebody would show it who has watched it. */
export interface Quarry {
  /** Who would show it. */
  mentor: Id | undefined;
  kind: PreyKind;
  /** Where it is, or where another one comes. */
  pos: Position;
  isThere: boolean;
}
export interface Guide {
  /** Undefined if no way leads there. */
  wayTo: (state: State, lead: Lead) => Way | undefined;
  /** Around walls and thorns, and around water where that is quicker, as a cat would walk. */
  courseTo: (from: Position, spot: Vec2) => Course;
  /** What is open in this quest. Without anything that has no place of its own. */
  aimsOf: (state: State, quest: Id) => readonly Aim[];
  /** The prey that a running quest asks for. */
  quarry: (state: State) => Quarry | undefined;
  /** The quest that the player has chosen, or else the first one of the story. */
  followed: (state: State) => Id | undefined;
  /** What the display shows by now. The same list until something new comes. */
  known: (state: State) => readonly Feature[];
  /** What the first open lesson practises. */
  practised: (state: State) => Feature | undefined;
  /** The lesson with the ball of moss is not over. */
  isPlaying: (state: State) => boolean;
  /** Nothing has been done yet in the very first lesson. */
  isNew: (state: State) => boolean;
  /** Whether both look the same on the screen. */
  looksAlike: (before: State['quests'], now: State['quests']) => boolean;
}

/** Running time only moves a bar. In steps, or it would redraw the display 20 times a second. */
const BAR_STEPS = 20;
/** After so many misses the mentor helps, GDD §12.1. */
export const COACH_AFTER = 3;
/** Whoever is this close to where something happens needs no arrow. */
const NEARBY = 8;
/** Prey this close is in the picture on every screen. */
const IN_SIGHT = 5;

/** A cat slides along a wall that its shoulder touches, so that does not bar the way. */
const SHOULDER = 0.8;

const between = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** Knows where a quest goes on and how to get there. */
export function createGuide(
  world: World,
  {
    pois,
    sockets,
    quests: defs,
    dialogs,
  }: Pick<ContentPack, 'pois' | 'sockets' | 'quests' | 'dialogs'>,
  { movement, hunt }: Pick<Balance, 'movement' | 'hunt'>,
): Guide {
  const reach = movement.interactionRange;
  const ballOf = createBall({ quests: defs, sockets });
  const endsOf = ({ zone, place, npc, prey, pos }: Lead): Position[] => {
    if (npc !== undefined || prey !== undefined) return pos ? [{ zone, ...pos }] : [];
    return pois
      .filter((poi) => (place === undefined ? poi.zone === zone : poi.id === place))
      .flatMap((poi) => standsAt(world, poi, reach).map((point) => ({ zone: poi.zone, ...point })));
  };
  const toPlace = (id: Id): Lead | undefined => {
    const place = pois.find((poi) => poi.id === id);
    return place && { zone: place.zone, place: id };
  };
  const toCat = ({ npcs }: State, npc: Id): Lead | undefined => {
    const cat = npcs[npc];
    if (!cat) return undefined;
    const { zone, x, y } = cat.pos;
    return { zone, npc, pos: { x, y } };
  };
  const toPrey = ({ zone, x, y }: Position, prey: Caught): Lead => ({
    zone,
    prey,
    pos: { x, y },
  });
  const isWithin = ({ player }: State, { zone, x, y }: Position, tiles: number) =>
    player.pos.zone === zone && between(player.pos, { x, y }) <= tiles;

  const roundOf = ({ prey }: QuestDef): Position[] =>
    (prey?.way ?? []).flatMap((stop) => sockets.filter((place) => place.id === stop));
  const quarryOf = (state: State, def: QuestDef): Quarry | undefined => {
    const way = roundOf(def);
    const [first] = way;
    if (!def.prey || !first) return undefined;
    const { player, world: here } = state;
    const animal = here.zones[first.zone].prey.find(
      ({ quest, mode }) => quest === def.id && mode !== 'flee',
    );
    const isHere = player.pos.zone === first.zone;
    const next = isHere ? arrivalOf(way, player.pos, hunt.lesson.distance) : first;
    const pos = animal?.pos ?? next ?? first;
    const mentor = def.report?.npc;
    return { mentor, kind: def.prey.kind, pos, isThere: animal !== undefined };
  };
  /** Where the quest has its prey. In sight of it the arrow goes, unless the mentor helps. */
  const toHunt = (state: State, def: QuestDef): Lead | undefined => {
    const quarry = quarryOf(state, def);
    if (!quarry) return undefined;
    const isInSight = quarry.isThere && isWithin(state, quarry.pos, IN_SIGHT);
    return isInSight && state.tutorial.misses < COACH_AFTER
      ? undefined
      : toPrey(quarry.pos, quarry.kind);
  };
  /** There is something to eat, in the bag or in the pile. */
  const hasMeal = ({ player, freshKill, tick }: State) =>
    oldestFresh([...player.prey, ...freshKill], tick) !== undefined;
  /** The next meal: a piece that still lies somewhere, or else a new catch. */
  const toMeal = (state: State, def: QuestDef): Lead | undefined => {
    const supply = supplyOf(state);
    return supply?.pos ? toPrey(supply.pos, supply.item.kind) : toHunt(state, def);
  };
  /** Hungry ones first, then the nearest. */
  const toGuest = (state: State, npcs: readonly Id[]): Lead | undefined => {
    const { npcs: cats, player, schedule } = state;
    const [guest] = npcs
      .flatMap((id) => {
        const cat = cats[id];
        if (!cat) return [];
        const isHere = cat.pos.zone === player.pos.zone;
        const distance = isHere ? between(cat.pos, player.pos) : Infinity;
        return [{ id, distance, hasEaten: schedule.needs[id]?.meal !== undefined }];
      })
      .sort((a, b) => Number(a.hasEaten) - Number(b.hasEaten) || a.distance - b.distance);
    return guest && toCat(state, guest.id);
  };

  const leadTo = (
    state: State,
    { proof }: Objective,
    def: QuestDef,
    step: Step | undefined,
  ): Lead | undefined => {
    // The ball is in sight or close to it, and the arrow shows what to play with.
    const ball = def.ball && ballOf(state);
    switch (proof.kind) {
      case 'play':
        return ball && toPrey(ball.pos, 'ball');
      case 'visit': {
        const { zone, socket } = proof;
        return pois.some(({ id }) => id === socket) && socket !== undefined
          ? { zone, place: socket }
          : { zone };
      }
      case 'follow': {
        // Whoever has lost the guide has to fetch it first.
        const cat = toCat(state, proof.npc);
        return cat?.zone === state.player.pos.zone ? { zone: proof.zone } : cat;
      }
      case 'talk':
        return toCat(state, proof.npc);
      case 'choice': {
        const asked = dialogs.find(({ id }) => id === proof.node);
        return asked && toCat(state, asked.speaker);
      }
      case 'scent':
      case 'crouch': {
        if (ball) return toPrey(ball.pos, 'ball');
        // The lesson takes place where the mentor waits and where its prey goes around.
        const [mentor] = Object.keys(step?.stations ?? {});
        const cat = mentor === undefined ? undefined : state.npcs[mentor];
        const isAway =
          cat && ![cat.pos, ...roundOf(def)].some((pos) => isWithin(state, pos, NEARBY));
        if (isAway) return toCat(state, cat.id);
        return proof.kind === 'scent' ? toHunt(state, def) : undefined;
      }
      case 'catch':
        return toHunt(state, def);
      case 'deposit': {
        const supply = supplyOf(state);
        return supply && !supply.pos ? toPlace(proof.destination) : toMeal(state, def);
      }
      case 'offer':
        // The offer comes from the pile. What is still in the bag has to get there first.
        if (oldestFresh(state.freshKill, state.tick)) return toGuest(state, proof.npcs);
        return hasMeal(state) ? toPlace(PILE) : toMeal(state, def);
      case 'consume':
        return hasMeal(state) ? toPlace(PILE) : toMeal(state, def);
      case 'drink':
        return toPlace(WATER);
      case 'sleep':
        return toPlace(sleepingPlace(state));
      default:
        return undefined;
    }
  };

  /** The last way around something. It stays the same as long as both ends are on their tiles. */
  let trail: { grid: Grid; from: number; to: number; points: readonly Vec2[] } | undefined;
  const courseTo: Guide['courseTo'] = ({ zone, x, y }, spot) => {
    const grid = world.grids[zone];
    const pos = { x, y };
    const [from, to] = [tileAt(grid, pos), tileAt(grid, spot)];
    // Whoever already stands in the water or on foreign land walks straight out of it.
    const foreign = grid.foreign[from] === 1;
    const isPlain = (tile: number) =>
      grid.shallow[tile] !== 1 && grid.thorns[tile] !== 1 && (foreign || grid.foreign[tile] !== 1);
    const isOpen = isPlain(from) ? isPlain : undefined;
    const sees = (point: Vec2) => isLineClear(grid, pos, point, movement.radius * SHOULDER, isOpen);
    if (sees(spot)) return { next: spot, tiles: between(pos, spot) };
    if (trail?.grid !== grid || trail.from !== from || trail.to !== to) {
      const points = findPath(grid, pos, spot, movement.radius, { foreign })?.points ?? [];
      trail = { grid, from, to, points };
    }
    const { points } = trail;
    const at = Math.max(0, points.findLastIndex(sees));
    const [next = spot, ...rest] = points.slice(at);
    const tiles = [next, ...rest].reduce(
      (sum, point, index, all) => sum + between(all[index - 1] ?? pos, point),
      0,
    );
    return { next, tiles };
  };

  let known: readonly Feature[] = [];
  /** What the player has to do first, in the quest that comes first. */
  const firstOf = (state: State) => {
    const [task] = runningQuests(state.quests, defs);
    const [objective] = task ? openObjectives(task.quest, task.def) : [];
    return task && { ...task, objective };
  };

  return {
    wayTo(state, lead) {
      const [best] = endsOf(lead)
        .flatMap((point) => {
          const route = world.route(state.player.pos, point, (zone) => isOpenZone(state, zone));
          return route ? [{ point, route }] : [];
        })
        .sort((a, b) => a.route.tiles - b.route.tiles);
      if (!best) return undefined;
      const way = best.route.portals;
      const next = world.portals.find(({ id }) => id === way[0]);
      if (!next) {
        const { x, y } = best.point;
        const isSpot = lead.place !== undefined || lead.pos !== undefined;
        return isSpot ? { way, via: undefined, waypoint: { x, y } } : undefined;
      }
      const via = world.portals.find(({ id }) => id === next.to)?.zone;
      return { way, via, waypoint: exitOf(next, world.grids[next.zone]) };
    },
    courseTo,
    aimsOf(state, id) {
      const task = runningQuests(state.quests, defs).find(({ quest }) => quest.id === id);
      if (!task) return [];
      const { quest, def } = task;
      const end = quest.status === 'ready' && def.report && toCat(state, def.report.npc);
      const step = def.steps[quest.stepIndex];
      return [
        ...(end ? [{ objective: REPORT, lead: end }] : []),
        ...openObjectives(quest, def).flatMap((objective): Aim[] => {
          const lead = leadTo(state, objective, def, step);
          const { proof } = objective;
          const cat = proof.kind === 'follow' ? { cat: proof.npc } : {};
          return lead ? [{ objective: objective.id, lead, ...cat }] : [];
        }),
      ];
    },
    quarry(state) {
      const task = runningQuests(state.quests, defs).find(({ def }) => def.prey);
      return task && quarryOf(state, task.def);
    },
    followed(state) {
      const running = runningQuests(state.quests, defs).map(({ quest }) => quest.id);
      return running.find((id) => id === state.world.pinnedQuest) ?? running[0];
    },
    known({ quests }) {
      const ahead = defs.flatMap(({ id, steps }) => {
        const quest = quests[id];
        const isOver = quest?.status === 'ready' || quest?.status === 'completed';
        const from = quest?.status === 'active' ? quest.stepIndex + 1 : 0;
        return isOver ? [] : steps.slice(from).flatMap(({ teaches = [] }) => teaches);
      });
      const next = FEATURES.filter((feature) => !ahead.includes(feature));
      if (next.join() !== known.join()) known = next;
      return known;
    },
    practised(state) {
      const first = firstOf(state);
      if (!first) return undefined;
      const { quest, objective } = first;
      if (quest.status === 'ready') return 'interact';
      switch (objective?.proof.kind) {
        case 'play':
          return objective.proof.isJump ? 'act' : 'move';
        case 'crouch':
          return 'sneak';
        case 'scent':
          return 'scent';
        case 'catch':
          return 'act';
        case 'choice':
        case 'talk':
          return 'interact';
        default:
          return undefined;
      }
    },
    isPlaying(state) {
      const first = firstOf(state);
      const kind = first?.objective?.proof.kind;
      return first?.def.ball !== undefined && (kind === 'play' || kind === 'crouch');
    },
    isNew(state) {
      const first = firstOf(state);
      const [start] = first?.def.ball ?? [];
      return (
        start !== undefined && first !== undefined && ballStop(first.quest, first.def) === start
      );
    },
    looksAlike(before, now) {
      const lookOf = ({ defId, status, stepIndex, objectives }: QuestInstance) => {
        const steps = defs.find(({ id }) => id === defId)?.steps ?? [];
        const progress = steps.flatMap((step) =>
          step.objectives.map(({ id, count, target }) => {
            const done = objectives[id] ?? 0;
            return count === 'duration' ? Math.floor((done / target) * BAR_STEPS) : done;
          }),
        );
        return [defId, status, stepIndex, ...progress].join();
      };
      const ids = Object.keys(now);
      return (
        ids.length === Object.keys(before).length &&
        ids.every((id) => {
          const [old, quest] = [before[id], now[id]];
          return old === quest || (old && quest && lookOf(old) === lookOf(quest));
        })
      );
    },
  };
}
