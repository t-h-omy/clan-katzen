import type { LessonPrey } from '../ai/prey.ts';
import type { ContentPack, Proof, QuestDef } from '../core/content.ts';
import type { Id } from '../core/ids.ts';
import { countedObjectives, openObjectives, runningQuests } from '../core/quests.ts';
import type { GameState, Position, PreyItem } from '../core/state.ts';
import { ZONE_IDS } from '../core/state.ts';
import { oldestFresh } from './food-items.ts';

type State = Readonly<GameState>;

/** A fresh piece that the player can still bring home, and where it lies. */
export interface Supply {
  item: PreyItem;
  /** Missing while it is in the bag. */
  pos?: Position;
}
/** What the player carries comes first, then whatever lies around, nearest catch first. */
export function supplyOf({ player, world, tick }: State): Supply | undefined {
  const carried = oldestFresh(player.prey, tick);
  if (carried) return { item: carried };
  const { zone } = player.pos;
  const lying = [zone, ...ZONE_IDS.filter((id) => id !== zone)].flatMap(
    (id) => world.zones[id].ground,
  );
  return lying.find(({ item }) => item.spoilAtTick > tick);
}

export interface LessonHunt {
  /** The prey of the lesson under way. */
  prey: (state: State) => LessonPrey | undefined;
  /** Catching it is what the lesson asks for now, and the player is where it lives. */
  isPractice: (state: State) => boolean;
}

/**
 * Prey of the lessons, SYSTEMS O2. Another animal comes for as long as the lesson asks
 * for a scent or a catch, or for food that is nowhere left. Nothing that the player
 * already owns is made worthless by it.
 */
export function createLessonPrey({
  quests: defs,
  sockets,
}: Pick<ContentPack, 'quests' | 'sockets'>): LessonHunt {
  const ways = new Map(
    defs.flatMap(({ id, prey }): [Id, Position[]][] => {
      if (!prey) return [];
      const stops = prey.way.map((stop) => {
        const place = sockets.find((socket) => socket.id === stop);
        if (!place) throw new Error(`Missing place ${stop}`);
        const { zone, x, y } = place;
        return { zone, x, y };
      });
      return [[id, stops]];
    }),
  );
  const taskOf = ({ quests }: State) => runningQuests(quests, defs).find(({ def }) => def.prey);

  const isNeeded = (state: State, task: ReturnType<typeof taskOf>): boolean => {
    const open = task ? countedObjectives(task.quest, task.def).map(({ proof }) => proof.kind) : [];
    const asksFor = (...kinds: Proof['kind'][]) => kinds.some((kind) => open.includes(kind));
    if (asksFor('scent', 'catch')) return true;
    if (supplyOf(state)) return false;
    if (asksFor('deposit')) return true;
    return asksFor('offer', 'consume') && !oldestFresh(state.freshKill, state.tick);
  };

  return {
    prey(state) {
      const task = taskOf(state);
      const def: QuestDef | undefined = task?.def;
      const way = def && ways.get(def.id);
      if (!def?.prey || !way) return undefined;
      return { quest: def.id, kind: def.prey.kind, way, isNeeded: isNeeded(state, task) };
    },
    isPractice(state) {
      const task = taskOf(state);
      const zone = task && ways.get(task.def.id)?.[0]?.zone;
      if (!task || zone !== state.player.pos.zone) return false;
      const open = openObjectives(task.quest, task.def);
      return open.some(({ proof, isOptional }) => proof.kind === 'catch' && !isOptional);
    },
  };
}
