import type { Balance } from '../core/balance.ts';
import type { ContentPack, DialogNode, DialogOption, LineTier, Occasion } from '../core/content.ts';
import type { Id } from '../core/ids.ts';
import { portionsOf } from '../core/ledger.ts';
import type { GameState, NpcState } from '../core/state.ts';
import { WAS_FED } from './bonds.ts';
import type { Food } from './food.ts';
import { oldestFresh } from './food-items.ts';
import { isInRange } from './interaction.ts';
import type { Quests } from './quests.ts';
import type { ModalRule } from './session.ts';

type State = Readonly<GameState>;
/** For so many days a cat speaks about what it remembers. */
const MEMORY_DAYS = 3;
/** Too few bundles for a bad day. */
const LOW_HERBS = 3;
const HURT_BELOW = 60;
const HUNGRY_BELOW = 30;

export interface Offer {
  node: DialogNode;
  /** Set when the talk belongs to a quest. */
  quest?: Id;
  /** A decision or the report. Everything else can wait. */
  isDue: boolean;
}
export interface Talks {
  /** What this cat has to say now. The same until something happens. */
  offer: (state: State, npc: Id) => Offer | undefined;
  /** The answer to a meal the cat has just been given. */
  thanks: (state: State, npc: Id) => DialogNode | undefined;
  /** Why this answer cannot be given now, as a text key of its own or as a known reason. */
  refusal: (state: State, npc: Id, option: DialogOption) => 'closed' | 'empty' | undefined;
  /** Node that follows an answer, as things stood before it was given. */
  following: (state: State, npc: Id, option: DialogOption) => Id | undefined;
  /** The cat that is about to speak before the whole clan. */
  speaker: (state: State) => Id | undefined;
  modal: ModalRule;
}

/** Later entries first on later days, so that nobody says the same every morning. */
const turn = <T>(items: readonly T[], by: number): T[] => {
  const at = items.length === 0 ? 0 : by % items.length;
  return [...items.slice(at), ...items.slice(0, at)];
};

/** GDD §10.4: the story comes first, then what is urgent, then memories, then the day. */
export function createTalks(
  { dialogs }: Pick<ContentPack, 'dialogs'>,
  { food, borders, movement }: Balance,
  lineOf: Quests['lineOf'],
  meals: Pick<Food, 'offer' | 'offerTo'>,
): Talks {
  const nodes = new Map(dialogs.map((node) => [node.id, node]));
  const [critical = 0, , good = 0] = food.bands;

  const fits = (state: State, cat: NpcState, when: Occasion): boolean => {
    const { player, tick, day, minuteOfDay, quests, chronicle, schedule } = state;
    const isMade = (node: Id) => Object.values(quests).some(({ choices }) => node in choices);
    const portions = portionsOf(state.freshKill);
    const checks: Record<keyof Occasion, () => boolean> = {
      before: () => when.before !== undefined && !isMade(when.before),
      after: () => when.after !== undefined && isMade(when.after),
      fromDay: () => day >= (when.fromDay ?? 0),
      untilDay: () => day <= (when.untilDay ?? day),
      from: () => minuteOfDay >= (when.from ?? 0),
      until: () => minuteOfDay < (when.until ?? Infinity),
      weather: () => when.weather?.includes(state.weather) === true,
      earned: () => chronicle.achievements.some(({ id }) => id === when.earned),
      stock: () => (when.stock === 'good' ? portions >= good : portions < critical),
      herbs: () => state.herbStock <= LOW_HERBS,
      borders: () => Object.values(state.markers).some(({ freshness }) => freshness < borders.weak),
      player: () =>
        when.player === 'hungry'
          ? player.hunger < HUNGRY_BELOW
          : player.injury !== 'none' || player.hp < HURT_BELOW,
      canShare: () => oldestFresh(player.prey, tick) !== undefined && !schedule.needs[cat.id]?.meal,
      remembers: () =>
        cat.memories.some(
          ({ result, day: then }) => result === when.remembers && day - then <= MEMORY_DAYS,
        ),
    };
    return (Object.keys(when) as (keyof Occasion)[]).every((key) => checks[key]());
  };

  const linesOf = (state: State, cat: NpcState, tier: LineTier): DialogNode[] => {
    const own = dialogs.filter((node) => node.speaker === cat.id && node.tier === tier);
    return turn(
      own.filter(({ when = {} }) => fits(state, cat, when)),
      state.day,
    );
  };

  const offer: Talks['offer'] = (state, npc) => {
    const cat = state.npcs[npc];
    if (!cat) return undefined;
    const story = lineOf(state, npc);
    const told = story && nodes.get(story.node);
    if (story && told) return { node: told, quest: story.quest, isDue: story.isDue };
    const urgent = linesOf(state, cat, 'now');
    // A wound or hunger of the player matters more than anything the clan is short of.
    const first = urgent.find(({ when }) => when?.player !== undefined) ?? urgent[0];
    if (first) return { node: first, isDue: false };
    const rest = (['memory', 'moment', 'always'] as const).flatMap((tier) =>
      linesOf(state, cat, tier),
    );
    // Asked again, a cat goes on to its next line. Only the first talk of a day counts.
    const [next] = turn(rest, cat.talksToday ?? 0);
    return next && { node: next, isDue: false };
  };

  const isBeside = ({ player }: State, cat: NpcState): boolean =>
    isInRange(player.pos, cat, movement.interactionRange);

  const refusal: Talks['refusal'] = (state, npc, { closedKey, deed }) => {
    if (closedKey !== undefined) return 'closed';
    return deed && meals.offerTo(state, npc) === 'empty' ? 'empty' : undefined;
  };

  const ceremonies = dialogs.filter(({ ceremony }) => ceremony);
  return {
    offer,
    refusal,
    following: (state, npc, { deed, next, whenFed }) =>
      deed && meals.offerTo(state, npc) === 'thanks' ? (whenFed ?? next) : next,
    speaker: (state) =>
      ceremonies.find(({ id, speaker }) => lineOf(state, speaker)?.node === id)?.speaker,
    thanks: (state, npc) => {
      const cat = state.npcs[npc];
      return cat && linesOf(state, cat, 'memory').find(({ when }) => when?.remembers === WAS_FED);
    },
    modal(state, command) {
      if (command.type === 'Talk') {
        const { npc, node } = command;
        const cat = state.npcs[npc];
        const said = offer(state, npc);
        if (!cat || !isBeside(state, cat) || said?.node.id !== node || said.isDue) return undefined;
        return {
          facts: [{ type: 'npcTalked', actor: 'player', payload: { npcId: npc, nodeId: node } }],
        };
      }
      if (command.type !== 'ChooseDialog') return undefined;
      const { node: nodeId, choice: choiceId } = command;
      const asked = nodes.get(nodeId);
      const cat = asked && state.npcs[asked.speaker];
      const option = asked?.options?.find(({ id }) => id === choiceId);
      if (!cat || !option || refusal(state, cat.id, option)) return undefined;
      const said = offer(state, cat.id);
      if (!isBeside(state, cat) || said?.node !== asked || said.quest === undefined)
        return undefined;
      const deed = option.deed && meals.offer(state, cat.id);
      return {
        ...(deed?.patch && { patch: deed.patch }),
        facts: [
          { type: 'npcTalked', actor: 'player', payload: { npcId: cat.id, nodeId } },
          {
            type: 'choiceMade',
            actor: 'player',
            payload: { nodeId, choiceId, instanceId: said.quest },
          },
          ...(deed?.facts ?? []),
        ],
      };
    },
  };
}
