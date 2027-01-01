import type { ContentPack, DialogNode, Occasion } from './content.ts';
import type { Id } from './ids.ts';

/** What a page may name. The game fills in exactly these. */
export const TALK_VALUES = ['currentName', 'apprenticeName'] as const;
export type TalkValue = (typeof TALK_VALUES)[number];

const MAX_PAGES = 3;
const MAX_CEREMONY = 6;

/** Everything that cats say can be said: complete, short and by the right cat. */
export function validateTalk(
  pack: Pick<
    ContentPack,
    'dialogs' | 'quests' | 'npcs' | 'strangers' | 'encounters' | 'achievements' | 'texts'
  >,
  report: (path: string, message: string) => void,
): void {
  const { dialogs, quests, npcs, strangers, encounters, achievements, texts } = pack;
  const nodes = new Map(dialogs.map((node) => [node.id, node]));
  const isCat = (id: Id) => [...npcs, ...strangers].some((cat) => cat.id === id);

  const sentence = (path: string, key: string) => {
    const words = Object.hasOwn(texts, key) ? texts[key] : undefined;
    if (words === undefined) report(path, `missing text ${key}`);
    for (const [, name = ''] of words?.matchAll(/\{(\w*)\}/g) ?? []) {
      if (!(TALK_VALUES as readonly string[]).includes(name)) report(path, `unknown value ${name}`);
    }
  };
  const node = (path: string, id: Id): DialogNode | undefined => {
    const found = nodes.get(id);
    if (!found) report(path, `unknown dialog node ${id}`);
    return found;
  };
  const following = ({ options = [], next }: DialogNode): Id[] =>
    [...options.flatMap((option) => [option.next, option.whenFed]), next].filter(
      (id) => id !== undefined,
    );

  /** Pages of the longest way through a talk. */
  const length = (from: DialogNode, before: readonly DialogNode[]): number => {
    if (before.includes(from)) {
      report(`dialog:${from.id}`, 'talk without end');
      return 0;
    }
    const ways = following(from).map((id) => {
      const next = nodes.get(id);
      return next ? length(next, [...before, from]) : 0;
    });
    return from.pages.length + Math.max(0, ...ways);
  };

  const occasion = (path: string, when: Occasion) => {
    const { before, after, earned, from = 0, until = 1440, fromDay = 1, untilDay } = when;
    for (const id of [before, after]) {
      if (id !== undefined && !node(path, id)?.options) report(path, `${id} asks nothing`);
    }
    if (earned !== undefined && !achievements.some(({ id }) => id === earned)) {
      report(path, `unknown achievement ${earned}`);
    }
    if (from < 0 || until > 1440 || from >= until) report(path, 'no such time');
    if (fromDay < 1 || fromDay > (untilDay ?? fromDay)) report(path, 'no such day');
    if (when.weather?.length === 0) report(path, 'no such weather');
  };

  const seen = new Set<Id>();
  for (const entry of dialogs) {
    const { id, speaker, pages, options, next, tier, when } = entry;
    const path = `dialog:${id}`;
    if (seen.has(id)) report(path, 'duplicate ID');
    seen.add(id);
    if (!isCat(speaker)) report(path, `unknown npc ${speaker}`);
    for (const key of pages) sentence(path, key);
    if (pages.length === 0) report(path, 'no page');
    if (length(entry, []) > (entry.ceremony ? MAX_CEREMONY : MAX_PAGES)) {
      report(path, 'too many pages');
    }
    if (options) {
      if (options.length < 2 || options.length > 4) report(path, 'needs two to four answers');
      if (new Set(options.map((option) => option.id)).size !== options.length) {
        report(path, 'answer listed twice');
      }
      for (const { labelKey, closedKey, deed, whenFed, next: after } of options) {
        sentence(path, labelKey);
        if (closedKey !== undefined) sentence(path, closedKey);
        if (closedKey !== undefined && (after ?? deed))
          report(path, 'a closed answer does nothing');
        if (whenFed !== undefined && !deed) report(path, 'offers no meal');
      }
      if (options.every(({ closedKey }) => closedKey !== undefined)) report(path, 'no way out');
      if (next !== undefined) report(path, 'goes on without an answer');
    }
    for (const target of following(entry)) node(path, target);
    if (when && tier === undefined) report(path, 'only everyday lines have an occasion');
    if (when) occasion(path, when);
    if (tier !== undefined && (following(entry).length > 0 || options || entry.card)) {
      report(path, 'an everyday line stands alone');
    }
  }
  for (const { id } of npcs) {
    const hasWords = dialogs.some(
      ({ speaker, tier, when }) => speaker === id && tier === 'always' && !when,
    );
    if (!hasWords) report(`npc:${id}`, 'has nothing to say on some days');
  }

  const isOffer = (id: Id) => nodes.get(id)?.options?.some(({ deed }) => deed !== undefined);
  const used = new Set<Id>();
  /** `asked` are the questions whose answers the quest waits for. */
  const use = (path: string, cat: Id, id: Id, asked: readonly Id[]) => {
    const said = node(path, id);
    if (said && said.speaker !== cat) report(path, `${id} is not a line of ${cat}`);
    if (said?.tier !== undefined) report(path, `${id} is an everyday line`);
    if (said?.options && !asked.includes(id)) report(path, `nothing depends on ${id}`);
    const open = [id];
    for (let next = open.pop(); next !== undefined; next = open.pop()) {
      const current = nodes.get(next);
      if (!current || used.has(next)) continue;
      used.add(next);
      if (next !== id && current.options) report(path, `${next} asks in the middle of a talk`);
      open.push(...following(current));
    }
  };
  for (const { id, npc, node: question } of encounters) {
    use(`encounter:${id}`, npc, question, [question]);
  }
  for (const { id, steps, report: end } of quests) {
    const path = `quest:${id}`;
    const asked = steps.flatMap(({ objectives }) =>
      objectives.flatMap(({ proof }) => (proof.kind === 'choice' ? [proof.node] : [])),
    );
    for (const step of steps) {
      const at = `${path}/${step.id}`;
      const hungry = step.objectives.flatMap(({ proof }) =>
        proof.kind === 'offer' ? proof.npcs : [],
      );
      for (const [cat, line] of Object.entries(step.lines)) {
        use(at, cat, line, hungry.includes(cat) ? [line] : asked);
        if (isOffer(line) && !hungry.includes(cat)) report(at, `${line} offers a meal in vain`);
      }
      for (const cat of hungry) {
        if (!isOffer(step.lines[cat] ?? '')) report(at, `nobody can offer ${cat} a meal`);
      }
      for (const { proof } of step.objectives) {
        if (proof.kind !== 'choice') continue;
        const question = node(at, proof.node);
        if (question && !question.options?.some((option) => option.id === proof.option)) {
          report(at, `unknown option ${proof.option}`);
        }
        if (!Object.values(step.lines).includes(proof.node)) report(at, 'nobody asks for it');
      }
    }
    if (!end) continue;
    for (const [cat, line] of Object.entries(end.lines)) use(path, cat, line, []);
    use(path, end.npc, end.node, []);
  }
  for (const { id, tier } of dialogs) {
    if (tier === undefined && !used.has(id)) report(`dialog:${id}`, 'is never said');
  }
}
