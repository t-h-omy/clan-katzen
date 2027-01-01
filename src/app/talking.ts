import type { DomainFact, ModalCommand } from '../game/core/commands.ts';
import type { ContentPack, DialogNode, DialogOption } from '../game/core/content.ts';
import type { TextKey } from '../game/content/de.ts';
import type { Id } from '../game/core/ids.ts';
import type { GameState } from '../game/core/state.ts';
import { oldestFresh } from '../game/systems/food-items.ts';
import type { Talks } from '../game/systems/talk.ts';
import type { Talk, TalkOption } from '../ui/game/port.ts';

/** What is said without a question in between. */
interface Script {
  pages: readonly { speaker: Id; text: string; card: DialogNode['card'] }[];
  /** The question at its end. */
  asks: { node: Id; options: readonly DialogOption[] } | undefined;
}
interface Running {
  /** Whom the player has spoken to. */
  npc: Id;
  /** Undefined for an everyday talk. */
  quest: Id | undefined;
  script: Script;
  page: number;
  /** Counts as soon as the last page can be read. */
  due: ModalCommand | undefined;
  bond: number;
  reputation: number;
  /** The cat has just been fed. */
  isFed: boolean;
  /** Its report has ended this quest. */
  finished: Id | undefined;
  isOver: boolean;
}

export interface Talking {
  /** The same object until something changes. */
  view: () => Talk | undefined;
  /** False if this cat has nothing to say. */
  begin: (npc: Id) => boolean;
  /** False once there is nothing more to read. */
  turn: () => boolean;
  skip: () => void;
  /** False if the talk ends with this answer. */
  answer: (option: Id) => boolean;
  share: () => void;
  /** Does what had to wait, for example for a save that was being written. */
  catchUp: () => void;
  /** Ends the talk. False if a report that has been read shows its result first. */
  leave: () => boolean;
}

export function createTalking({
  dialogs,
  talks,
  state,
  transact,
}: {
  dialogs: ContentPack['dialogs'];
  talks: Pick<Talks, 'offer' | 'thanks' | 'refusal' | 'following'>;
  state: () => Readonly<GameState>;
  /** Undefined if it is not possible now. */
  transact: (command: ModalCommand) => readonly DomainFact[] | undefined;
}): Talking {
  const nodes = new Map(dialogs.map((node) => [node.id, node]));
  let now: Running | undefined;
  let turn = 0;
  let shown: Talk | undefined;

  const after = (id: Id | undefined) => (id === undefined ? undefined : nodes.get(id));
  /** Follows the nodes up to a question or the end. */
  const scriptOf = (start: DialogNode): Script => {
    const pages: Script['pages'][number][] = [];
    for (let node: DialogNode | undefined = start; node;) {
      const { id, speaker, card, options, next } = node;
      pages.push(
        ...node.pages.map((text, index) => ({
          speaker,
          text,
          card: index === 0 ? card : undefined,
        })),
      );
      if (options) return { pages, asks: { node: id, options } };
      node = after(next);
    }
    return { pages, asks: undefined };
  };

  const isLast = ({ page, script }: Running) => page >= script.pages.length - 1;
  const mealOf = ({ npc, quest, script, isFed }: Running) => {
    const { player, schedule, tick } = state();
    if (quest !== undefined || script.asks || !oldestFresh(player.prey, tick)) return undefined;
    if (!schedule.needs[npc]?.meal) return 'possible';
    return isFed ? undefined : 'over';
  };
  /** An answer that is not possible now stays in sight and says why. */
  const optionsOf = ({ npc, script: { asks } }: Running): TalkOption[] =>
    (asks?.options ?? []).map((option) => {
      const { id, labelKey, closedKey } = option;
      const refusal = talks.refusal(state(), npc, option);
      const lock = refusal === 'empty' ? 'dialog.pileEmpty' : closedKey;
      return { id, label: labelKey as TextKey, lock: refusal && (lock as TextKey) };
    });
  const show = () => {
    turn += 1;
    const page = now?.script.pages[now.page];
    if (!now || !page) {
      shown = undefined;
      return;
    }
    const { npc, script, bond, reputation, finished } = now;
    shown =
      now.isOver && finished !== undefined
        ? { kind: 'end', turn, speaker: npc, quest: finished }
        : {
            kind: 'page',
            turn,
            npc,
            ...page,
            page: now.page + 1,
            pages: script.pages.length,
            options: isLast(now) ? optionsOf(now) : [],
            meal: isLast(now) ? mealOf(now) : undefined,
            bond,
            reputation,
          };
  };

  /** What an everyday talk has changed. A story speaks for itself. */
  const count = (talk: Running, facts: readonly DomainFact[]) => {
    for (const { type, payload } of facts) {
      if (type === 'questChanged' && payload.status === 'completed') {
        talk.finished = payload.instanceId;
      }
      if (talk.quest !== undefined) continue;
      if (type === 'bondChanged') talk.bond += payload.after - payload.before;
      if (type === 'reputationChanged') talk.reputation += payload.after - payload.before;
    }
  };
  /** Lets the talk count once it has been read. False if there is nothing to do or it must wait. */
  const settle = (): boolean => {
    if (!now?.due || !isLast(now)) return false;
    const { due } = now;
    // Out of the way first, because what it causes may ask again.
    now.due = undefined;
    const facts = transact(due);
    if (facts) count(now, facts);
    else now.due = due;
    return facts !== undefined;
  };
  const start = (talk: Pick<Running, 'npc' | 'quest' | 'script' | 'due'>) => {
    now = {
      bond: 0,
      reputation: 0,
      isFed: false,
      finished: undefined,
      isOver: false,
      page: 0,
      ...talk,
    };
    settle();
    show();
  };

  const turnPage = (): boolean => {
    if (!now || now.isOver) return false;
    if (isLast(now)) {
      if (now.script.asks) return true;
      settle();
      if (now.finished === undefined) return now.due?.type === 'Report';
      now.isOver = true;
    } else {
      now.page += 1;
      settle();
    }
    show();
    return true;
  };

  return {
    view: () => shown,
    begin(npc) {
      const offer = talks.offer(state(), npc);
      if (!offer) return false;
      const { node, quest, isDue } = offer;
      let due: ModalCommand | undefined = { type: 'Talk', npc, node: node.id };
      if (node.options) due = undefined;
      else if (isDue && quest !== undefined) due = { type: 'Report', instance: quest };
      start({ npc, quest, script: scriptOf(node), due });
      return true;
    },
    turn: turnPage,
    skip() {
      if (!now || isLast(now)) return;
      now.page = now.script.pages.length - 1;
      settle();
      show();
    },
    answer(id) {
      const asks = now?.script.asks;
      const option = asks?.options.find((other) => other.id === id);
      if (!now || !asks || !option || !isLast(now)) return true;
      // The answer itself may change what the cat would say.
      const next = after(talks.following(state(), now.npc, option));
      const facts = transact({ type: 'ChooseDialog', node: asks.node, choice: id });
      if (!facts) return true;
      if (!next) return false;
      start({ npc: now.npc, quest: now.quest, script: scriptOf(next), due: undefined });
      return true;
    },
    share() {
      if (!now || mealOf(now) !== 'possible') return;
      const { player, tick } = state();
      const item = oldestFresh(player.prey, tick);
      const facts = item && transact({ type: 'Give', target: now.npc, item: item.id });
      if (!facts) return;
      const thanks = talks.thanks(state(), now.npc);
      if (thanks) now = { ...now, script: scriptOf(thanks), page: 0 };
      now.isFed = true;
      count(now, facts);
      show();
    },
    catchUp() {
      if (settle()) show();
    },
    leave() {
      const isRead = now !== undefined && isLast(now);
      if (isRead && (now?.finished !== undefined || now?.due?.type === 'Report') && turnPage()) {
        return false;
      }
      now = undefined;
      show();
      return true;
    },
  };
}
