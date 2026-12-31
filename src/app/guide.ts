import type { ContentPack, Objective } from '../game/core/content.ts';
import type { Id } from '../game/core/ids.ts';
import { openObjectives, REPORT, runningQuests } from '../game/core/quests.ts';
import type { GameState, Position, QuestInstance, Vec2, ZoneId } from '../game/core/state.ts';
import { exitOf } from '../game/world/portals.ts';
import { standsAt } from '../game/world/validate-maps.ts';
import type { World } from '../game/world/world.ts';
import type { Lead } from '../ui/game/port.ts';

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
/** Something to do for a quest, and the place or the cat to go to for it. */
export interface Aim {
  objective: Id;
  lead: Lead;
}
export interface Guide {
  /** Undefined if no way leads there. */
  wayTo: (state: State, lead: Lead) => Way | undefined;
  /** What is open in this quest. Without anything that has no place of its own. */
  aimsOf: (state: State, quest: Id) => readonly Aim[];
  /** The quest that the player has chosen, or else the first one of the story. */
  followed: (state: State) => Id | undefined;
  /** Whether both look the same on the screen. */
  looksAlike: (before: State['quests'], now: State['quests']) => boolean;
}

/** Running time only moves a bar. In steps, or it would redraw the display 20 times a second. */
const BAR_STEPS = 20;

/** Knows where a quest goes on and how to get there. */
export function createGuide(
  world: World,
  { pois, quests: defs, dialogs }: Pick<ContentPack, 'pois' | 'quests' | 'dialogs'>,
  reach: number,
): Guide {
  const endsOf = ({ zone, place, npc, pos }: Lead): Position[] => {
    if (npc !== undefined) return pos ? [{ zone, ...pos }] : [];
    return pois
      .filter((poi) => (place === undefined ? poi.zone === zone : poi.id === place))
      .flatMap((poi) => standsAt(world, poi, reach).map((point) => ({ zone: poi.zone, ...point })));
  };

  const toCat = ({ npcs }: State, npc: Id): Lead | undefined => {
    const cat = npcs[npc];
    if (!cat) return undefined;
    const { zone, x, y } = cat.pos;
    return { zone, npc, pos: { x, y } };
  };
  const leadTo = (state: State, { proof }: Objective): Lead | undefined => {
    switch (proof.kind) {
      case 'visit': {
        const { zone, socket } = proof;
        return pois.some(({ id }) => id === socket) && socket !== undefined
          ? { zone, place: socket }
          : { zone };
      }
      case 'talk':
        return toCat(state, proof.npc);
      case 'choice': {
        const asked = dialogs.find(({ id }) => id === proof.node);
        return asked && toCat(state, asked.speaker);
      }
      default:
        return undefined;
    }
  };

  return {
    wayTo(state, lead) {
      const [best] = endsOf(lead)
        .flatMap((point) => {
          const route = world.route(state.player.pos, point);
          return route ? [{ point, route }] : [];
        })
        .sort((a, b) => a.route.tiles - b.route.tiles);
      if (!best) return undefined;
      const way = best.route.portals;
      const next = world.portals.find(({ id }) => id === way[0]);
      if (!next) {
        const { x, y } = best.point;
        const isSpot = lead.place !== undefined || lead.npc !== undefined;
        return isSpot ? { way, via: undefined, waypoint: { x, y } } : undefined;
      }
      const via = world.portals.find(({ id }) => id === next.to)?.zone;
      return { way, via, waypoint: exitOf(next, world.grids[next.zone]) };
    },
    aimsOf(state, id) {
      const task = runningQuests(state.quests, defs).find(({ quest }) => quest.id === id);
      if (!task) return [];
      const { quest, def } = task;
      if (quest.status === 'ready') {
        const lead = toCat(state, def.report.npc);
        return lead ? [{ objective: REPORT, lead }] : [];
      }
      return openObjectives(quest, def).flatMap((objective) => {
        const lead = leadTo(state, objective);
        return lead ? [{ objective: objective.id, lead }] : [];
      });
    },
    followed(state) {
      const running = runningQuests(state.quests, defs).map(({ quest }) => quest.id);
      return running.find((id) => id === state.world.pinnedQuest) ?? running[0];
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
