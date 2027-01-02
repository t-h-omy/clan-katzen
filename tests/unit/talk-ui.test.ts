import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { content } from '../../src/game/content/index.ts';
import type { TextKey } from '../../src/game/content/de.ts';
import type { GameState, QuestInstance } from '../../src/game/core/state.ts';
import { DEFAULT_BINDINGS } from '../../src/ui/bindings.ts';
import { PauseMenu } from '../../src/ui/game/PauseMenu.tsx';
import type { Play, PlayView, TalkEnd, TalkPage } from '../../src/ui/game/port.ts';
import { QuestBook } from '../../src/ui/game/QuestBook.tsx';
import { DonePanel, TalkPanel } from '../../src/ui/game/Talk.tsx';
import { TaskBanner } from '../../src/ui/game/TaskBanner.tsx';
import { CatArtContext } from '../../src/ui/ports.ts';
import { sliceGame } from '../fixtures/game.ts';

/** News is over at once unless a test looks at just that moment. */
let isNewsOn = false;
beforeEach(() => {
  isNewsOn = false;
});
vi.mock('../../src/ui/game/use-play.ts', () => ({
  useBrief: (value: unknown) => (isNewsOn ? value : undefined),
}));

const art = { portrait: () => {}, preview: () => {}, thing: () => {} };
/** Without the places where a long word may break. */
const render = (element: ReturnType<typeof createElement>) =>
  renderToStaticMarkup(createElement(CatArtContext, { value: art as never }, element)).replaceAll(
    '\u00ad',
    '',
  );
const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ ([,:])/g, '$1')
    .trim();
/** What is read aloud, and marks for the first focus and a pressed state. */
const buttonsOf = (html: string) =>
  [...html.matchAll(/<button([^>]*)>(.*?)<\/button>/g)].map(([, attributes = '', label = '']) =>
    [
      /aria-label="([^"]*)"/.exec(attributes)?.[1] ?? plain(label),
      ...(attributes.includes('data-first-focus') ? ['first'] : []),
      ...(attributes.includes('aria-pressed="true"') ? ['pressed'] : []),
      ...(attributes.includes('aria-disabled="true"') ? ['waits'] : []),
    ].join(' | '),
  );

/** The first lesson at this step, with these objectives met. */
function lesson(stepIndex: number, met: Record<string, number> = {}, status = 'active') {
  const quest = sliceGame().quests['T01'];
  if (!quest) throw new Error('no lesson');
  const objectives = { ...quest.objectives, ...met };
  return { T01: { ...quest, stepIndex, status, objectives } as QuestInstance };
}
const base = {
  touch: false,
  rank: 'apprentice',
  quests: lesson(4),
  followed: 'T01',
  aim: 'pile',
  lead: { zone: 'camp', place: 'pile' },
  bearing: 1,
  distance: 7,
  save: 'idle',
  mustSave: false,
  isHeld: false,
  achievements: [],
} as unknown as PlayView;
const { look } = (() => {
  const { player } = sliceGame() as { player: GameState['player'] };
  return { look: player.appearance };
})();
const play = {
  atlas: content,
  look,
  apprenticeName: 'Mondpfote',
  view: () => base,
  aims: () => ['pile', 'healerDen', 'apprenticeDen'],
  hasUnsaved: () => true,
} as unknown as Play;

const page: TalkPage = {
  kind: 'page',
  turn: 5,
  npc: 'leader',
  speaker: 'leader',
  text: 'talk.T01.named',
  page: 1,
  pages: 3,
  card: undefined,
  options: [],
  meal: undefined,
  bond: 0,
  reputation: 0,
};
/** The first question of the game, with these answers locked. */
const question = (locks: Record<string, TextKey> = {}): Partial<TalkPage> => {
  const options = content.dialogs.find(({ id }) => id === 'T01.naming')?.options ?? [];
  return {
    page: 3,
    options: options.map(({ id, labelKey }) => ({
      id,
      label: labelKey as TextKey,
      lock: locks[id],
    })),
  };
};
const talk = (
  changes: Partial<TalkPage> = {},
  view: Partial<PlayView> = {},
  bindings = DEFAULT_BINDINGS,
) =>
  render(
    createElement(TalkPanel, {
      play,
      view: { ...base, ...view },
      talk: { ...page, ...changes },
      name: 'Mondpfote',
      bindings,
    }),
  );
const end: TalkEnd = { kind: 'end', turn: 9, speaker: 'birch', quest: 'T01' };
const done = (view: Partial<PlayView>) =>
  render(
    createElement(DonePanel, {
      play,
      view: { ...base, quests: lesson(4, {}, 'completed'), ...view },
      talk: end,
      onLeave: () => undefined,
    }),
  );
const banner = (view: Partial<PlayView> = {}, isFolded = false) =>
  render(
    createElement(TaskBanner, {
      play,
      view: { ...base, ...view },
      bindings: DEFAULT_BINDINGS,
      isFolded,
      onFold: () => undefined,
    }),
  );
const book = (view: Partial<PlayView> = {}) =>
  render(
    createElement(QuestBook, { play, view: { ...base, ...view }, bindings: DEFAULT_BINDINGS }),
  );
const pause = (view: Partial<PlayView> = {}) =>
  render(
    createElement(PauseMenu, {
      play,
      view: { ...base, canSave: true, ...view },
      onLeave: () => undefined,
    }),
  );

describe('a page of a talk', () => {
  it('says who speaks, what they are and how much is still to come', () => {
    const html = talk();
    expect(html).toContain('>Eschenstern</h2>');
    expect(plain(html)).toContain('Anführer');
    expect(plain(html)).toContain('Seite 1 von 3');
    expect(html).toMatch(/aria-describedby="talk-role talk-words"/);
    // The key is on the button only where there is a keyboard.
    expect(buttonsOf(html)).toEqual(['Überspringen', 'E Weiter | first']);
    expect(buttonsOf(talk({}, { touch: true }))).toEqual(['Überspringen', 'Weiter | first']);
  });

  it('puts the name of the player into the words', () => {
    for (const { pages } of content.dialogs) {
      for (const text of pages) expect(plain(talk({ text })), text).not.toMatch(/[{}]/);
    }
    expect(plain(talk({ text: 'talk.T01.naming.2' }))).toContain('den Namen Mondpfote');
  });

  it('needs no page number and no way to skip if there is only one', () => {
    const html = talk({ pages: 1 });
    expect(plain(html)).not.toContain('Seite');
    expect(buttonsOf(html)).toEqual(['E Weiter | first']);
    // On the page before the last one, skipping would be the same as going on.
    expect(buttonsOf(talk({ page: 2 }))).toEqual(['E Weiter | first']);
  });

  it('is answered with one of its answers and nothing else', () => {
    const html = talk(question());
    // The usual one comes last, where the button to the next page was.
    expect(buttonsOf(html)).toEqual([
      'Gib mir noch einen Moment.',
      'Enter Ich bin bereit. | first',
    ]);
    // Every answer belongs to this page, so a second press does not carry over to the next.
    expect(html).toContain('data-aim="5/accept"');
    expect(html).toContain('data-aim="5/later"');
  });

  it('keeps an answer in sight that is not possible now, and says why', () => {
    const html = talk(question({ accept: 'dialog.pileEmpty' }));
    expect(buttonsOf(html)).toEqual([
      'Enter Gib mir noch einen Moment. | first',
      'Ich bin bereit. | waits',
    ]);
    const [, reason] = /aria-describedby="(lock-[^"]*)"/.exec(html) ?? [];
    expect(html).toContain(
      `<p id="${reason ?? ''}" class="note">Ich bin bereit.: Auf dem Haufen liegt nichts Frisches mehr.</p>`,
    );
    expect(talk(question())).not.toContain('lock-');
  });

  it('shows only keys that really press the button', () => {
    for (const changes of [{}, question()]) {
      expect(talk(changes, { touch: true })).not.toContain('<kbd>');
    }
    const interact = { code: 'Tab', label: 'Tab' };
    expect(buttonsOf(talk({}, {}, { ...DEFAULT_BINDINGS, interact }))).toEqual([
      'Überspringen',
      'Enter Weiter | first',
    ]);
  });

  it('shows the new name on its card', () => {
    const html = talk({ card: 'name' });
    expect(html).toMatch(/class="name-card".*<strong>Mondpfote<\/strong>.*Schülerkatze/);
    expect(talk()).not.toContain('name-card');
  });

  it('offers a portion, says who has eaten and what that has changed', () => {
    const last = { npc: 'reed', speaker: 'reed', text: 'talk.reed.share', pages: 1 };
    const possible = talk({ ...last, meal: 'possible' });
    expect(buttonsOf(possible)).toEqual(['Eine Portion geben', 'E Weiter | first']);
    const over = talk({ ...last, meal: 'over' });
    expect(buttonsOf(over)).toEqual(['E Weiter | first']);
    expect(plain(over)).toMatch(/hat heute schon gefressen/);
    const status = (html: string) => plain(/role="status"[^>]*>(.*?)<\/p>/.exec(html)?.[1] ?? '?');
    expect(status(possible)).toBe('');
    expect(status(talk({ ...last, bond: 5, reputation: 1 }))).toMatch(
      /^Freundschaft mit .+ \+5 · Ruf \+1$/,
    );
    expect(status(talk({ ...last, bond: -2 }))).toMatch(/−2$/);
  });
});

describe('the way back from another panel', () => {
  /** The panel takes the first of them. */
  const firstOf = (html: string) => buttonsOf(html).find((name) => name.endsWith('| first'));

  it('leads to the button that has opened it', () => {
    expect(firstOf(pause())).toBe('Fortsetzen | first');
    const ways = { quests: 'Aufgaben', help: 'Hilfe', settings: 'Einstellungen' } as const;
    for (const [closed, name] of Object.entries(ways)) {
      const view = { closed: closed as keyof typeof ways };
      expect(firstOf(pause(view))).toBe(`${name} | first`);
    }
    expect(firstOf(book())).toBe('Schließen | first');
    expect(firstOf(book({ closed: 'help' }))).toBe('Hilfe | first');
  });
});

describe('after the report', () => {
  it('waits for the save and then goes on', () => {
    for (const save of ['pending', 'saving'] as const) {
      const html = done({ mustSave: true, save });
      expect(plain(html)).toContain('✓ Deine Schülerernennung');
      expect(buttonsOf(html)).toEqual(['Weiter | first | waits']);
      expect(html).toMatch(/role="alert"[^>]*><\/p>/);
    }
    const html = done({ save: 'saved' });
    expect(plain(html)).toContain('Gespeichert');
    expect(buttonsOf(html)).toEqual(['Weiter | first']);
  });

  it('names the problem and the ways out of it', () => {
    const html = done({ mustSave: true, save: 'unsaved', problem: 'quota' });
    expect(buttonsOf(html).slice(0, 3)).toEqual([
      'Erneut versuchen | first',
      'Notexport',
      'Hauptmenü',
    ]);
    expect(plain(/role="alert"[^>]*>(.*?)<\/p>/.exec(html)?.[1] ?? '')).toMatch(
      /^Nicht gespeichert\. .+/,
    );
  });

  it('offers only what still helps once another tab has saved the same game', () => {
    const overtaken = { save: 'unsaved', problem: 'conflict' } as const;
    const html = done({ ...overtaken, mustSave: true });
    expect(buttonsOf(html)).toEqual(['Notexport | first', 'Hauptmenü']);
    expect(plain(html)).toContain(
      'Nicht gespeichert. Dieses Spiel wurde inzwischen in einem anderen Tab gespeichert.',
    );
    const menu = pause(overtaken);
    expect(buttonsOf(menu)).toContain('Notexport');
    expect(buttonsOf(menu)).toContain('Hauptmenü');
    for (const name of ['Erneut versuchen', 'Speichern']) {
      expect(buttonsOf(menu)).not.toContain(name);
    }
    expect(buttonsOf(pause({ ...overtaken, problem: 'quota' }))).toContain('Erneut versuchen');
    expect(buttonsOf(pause())).toContain('Speichern');
  });
});

describe('the banner', () => {
  it('says what to do, how far it is done and where to go', () => {
    const html = banner({ quests: lesson(4, { healerDen: 1 }) });
    expect(plain(html)).toContain(
      'Deine Schülerernennung Folge dem Pfeil zu drei Orten im Lager. 1/3 Frischbeutehaufen, 7 Felder',
    );
    // What changes with every step is not read out.
    expect(plain(/role="status"[^>]*>(.*?)<\/p>/.exec(html)?.[1] ?? '')).toBe(
      'Folge dem Pfeil zu drei Orten im Lager.',
    );
  });

  it('takes one line when it is folded, and says the title if it leads nowhere', () => {
    const folded = banner({}, true);
    expect(folded).toContain('class="task short"');
    expect(folded).not.toContain('task-title');
    expect(folded).not.toContain('task-hint');
    expect(folded).toMatch(/task-aim.*Frischbeutehaufen.*0\/3/);
    expect(buttonsOf(folded)[1]).toBe('Aufgabe ausklappen');
    const walk = banner({ quests: lesson(1), lead: undefined, aim: undefined }, true);
    expect(walk).toMatch(/task-title.*Deine Schülerernennung/);
    expect(walk).toContain('class="bar"');
  });

  it('gives way to the arrow of the own mark', () => {
    const html = banner({ goal: { zone: 'sand' }, lead: { zone: 'sand' } });
    expect(html).toContain('class="task short"');
    expect(html).toMatch(/task-title.*Deine Schülerernennung/);
    expect(plain(/class="task-aim">(.*?)<\/span><\/button>/.exec(html)?.[1] ?? '')).toBe('0/3');
    // It has no more to fold.
    expect(buttonsOf(html)).toHaveLength(1);
    expect(buttonsOf(banner())).toHaveLength(2);
  });

  it('shows for a moment what has just been done', () => {
    isNewsOn = true;
    const progress = { quest: 'T01', objective: 'pile' };
    const html = banner({ quests: lesson(4, { pile: 1 }), progress });
    expect(html).toMatch(/class="task-met">✓ Frischbeutehaufen · 1\/3</);
    expect(html).not.toContain('task-aim');
    expect(plain(/role="status"[^>]*>(.*?)<\/p>/.exec(html)?.[1] ?? '')).toBe(
      '✓ Frischbeutehaufen · 1/3',
    );
  });

  it('shows the end of the last lesson as well, although no task comes after it', () => {
    isNewsOn = true;
    const progress = { quest: 'T01', objective: 'pile' };
    const over = { quests: lesson(4, { pile: 1 }, 'completed'), followed: undefined };
    const html = banner({ ...over, lead: undefined, aim: undefined, progress });
    expect(html).toContain('class="task-met">✓ Frischbeutehaufen');
    expect(html).not.toContain('task-title');
    expect(html).not.toContain('task-hint');
    // Nothing is left to fold.
    expect(buttonsOf(html)).toHaveLength(1);
  });

  it('is there for a clock that stands, and otherwise only with a task', () => {
    const over = { quests: lesson(4, {}, 'completed'), followed: undefined, lead: undefined };
    expect(banner(over)).toBe('');
    expect(plain(banner({ isHeld: true }))).toContain('Deine Ausbildung wartet auf dich.');
    expect(plain(banner({ ...over, isHeld: true }))).toContain('Deine Ausbildung wartet auf dich.');
  });

  it('lets that note go first for a moment, where only one of both has room', () => {
    const [note, hint] = [
      'Deine Ausbildung wartet auf dich.',
      'Folge dem Pfeil zu drei Orten im Lager.',
    ];
    const spoken = (html: string) => plain(/role="status"[^>]*>(.*?)<\/p>/.exec(html)?.[1] ?? '');
    isNewsOn = true;
    const first = banner({ isHeld: true });
    expect(first).toContain(`class="task-held first">${note}`);
    expect(spoken(first)).toBe(note);
    expect(plain(first)).toContain(hint);
    isNewsOn = false;
    const later = banner({ isHeld: true });
    expect(later).toContain(`class="task-held">${note}`);
    expect(spoken(later)).toBe(hint);
    // Without a task nothing else would stand there.
    const over = { quests: lesson(4, {}, 'completed'), followed: undefined, lead: undefined };
    expect(banner({ ...over, isHeld: true })).toContain(`class="task-held first">${note}`);
    expect(banner()).not.toContain('task-held');
  });
});

describe('the questbook', () => {
  it('lists what is done, what is open, and shows the way to it', () => {
    const html = book({
      quests: lesson(4, { chase: 3, stalk: 1000, pounce: 2, name: 1, healerDen: 1 }),
    });
    const text = plain(html);
    expect(text).toContain('Deine Schülerernennung Von Eschenstern');
    expect(text).toContain('Folge dem Pfeil zu drei Orten im Lager. 1/3');
    for (const done of ['Laufen', 'Schleichen', 'Springen']) {
      expect(text).toContain(`✓ ${done}, erledigt`);
    }
    expect(text).toContain('✓ Heilerbau, erledigt');
    expect(text).toContain('○ Schülerbau, noch offen');
    expect(buttonsOf(html)).toEqual([
      'Route anzeigen: Frischbeutehaufen | pressed',
      'Route anzeigen: Schülerbau',
      'Auf Karte verfolgen | pressed',
      'Hilfe',
      'Schließen | first',
    ]);
  });

  it('does not claim to lead while the own mark does', () => {
    const html = book({ goal: { zone: 'sand' } });
    expect(html).not.toContain('aria-pressed="true"');
  });

  it('leads to the report like to any other aim', () => {
    const quests = lesson(4, { pile: 1, healerDen: 1, apprenticeDen: 1 }, 'ready');
    const html = render(
      createElement(QuestBook, {
        play: { ...play, aims: () => ['report'] },
        view: { ...base, quests, aim: 'report' },
        bindings: DEFAULT_BINDINGS,
      }),
    );
    expect(buttonsOf(html)[0]).toMatch(/^Route anzeigen: .*Birkenfeder.* \| pressed$/);
  });

  it('keeps what is over, with the achievements and their day', () => {
    const html = book({
      quests: lesson(4, {}, 'completed'),
      followed: undefined,
      achievements: [
        { id: 'A05', day: 1 },
        { id: 'A01', day: 3 },
      ],
    });
    const text = plain(html);
    expect(text).toContain('Gerade hast du keine Aufgabe.');
    expect(text).toContain('✓ Deine Schülerernennung, erledigt');
    expect(text).toMatch(/Wächter des Waldes .+ Tag 1 .+ Tag 3/);
    expect(buttonsOf(html)).toEqual(['Hilfe', 'Schließen | first']);
  });
});
