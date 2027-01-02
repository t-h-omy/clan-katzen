import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { content } from '../../src/game/content/index.ts';
import { TICKS_PER_DAY } from '../../src/game/core/clock.ts';
import { FEATURES } from '../../src/game/core/content.ts';
import type { HerbItem, PreyItem } from '../../src/game/core/state.ts';
import { DEFAULT_BINDINGS } from '../../src/ui/bindings.ts';
import { BagPanel } from '../../src/ui/game/Bag.tsx';
import { Hud } from '../../src/ui/game/Hud.tsx';
import { PlacePanel } from '../../src/ui/game/PlacePanel.tsx';
import type { Play, PlayView, Supply } from '../../src/ui/game/port.ts';
import { CatArtContext } from '../../src/ui/ports.ts';

/** Rendered once and never again, so nothing is waited for. */
vi.mock('../../src/ui/game/use-play.ts', () => ({
  useVitals: (play: Play) => play.vitals(),
  useBrief: (value: unknown) => value,
  useBriefs: (values?: readonly unknown[]) => values?.[0],
  useTurn: () => 0,
}));

const TODAY = 6;
const piece = (id: string, changes: Partial<PreyItem> = {}): PreyItem => ({
  id,
  kind: 'mouse',
  remainingPortions: 1,
  caughtAtTick: (TODAY - 1) * TICKS_PER_DAY,
  spoilAtTick: (TODAY + 1) * TICKS_PER_DAY,
  rootCatchId: id,
  source: 'player',
  actorId: 'player',
  ...changes,
});
const rabbit = piece('prey/1', { kind: 'rabbit', remainingPortions: 3 });
const old = piece('prey/2', { spoilAtTick: TODAY * TICKS_PER_DAY });
const herb = (id: string): HerbItem => ({ id, kind: 'yarrow', spotId: 'yarrow1', gatheredTick: 0 });

const fine = { short: false, penalty: 0, full: false };
const forecast: Supply['forecast'] = {
  day: TODAY,
  meal: 'evening',
  stock: 20,
  coming: 6,
  hungry: 11,
  emergency: false,
};
interface Scene {
  view?: Partial<PlayView>;
  supply?: Partial<Omit<Supply, 'forecast'>> & { forecast?: Partial<Supply['forecast']> };
}
function playOf({ view = {}, supply = {} }: Scene) {
  const shown = {
    zone: 'camp',
    known: FEATURES,
    prey: [],
    herbs: [],
    pile: 14,
    pileState: 'scarce',
    maxStamina: 100,
    quests: {},
    scent: 'off',
    smells: [],
    wind: 2,
    ...view,
  } as unknown as PlayView;
  const answer: Supply = {
    atPile: true,
    cats: 16,
    fed: 5,
    oldest: 'prey/9',
    doubts: { bag: fine, pile: fine },
    herbs: 5,
    ration: { ok: false, reason: 'notNeeded' },
    ...supply,
    forecast: { ...forecast, ...supply.forecast },
  };
  const vitals = {
    name: 'Mondpfote',
    hp: 100,
    stamina: 100,
    hunger: 90,
    energy: 100,
    day: TODAY,
    minuteOfDay: 780,
    season: 'newleaf',
    weather: 'clear',
  };
  const play = {
    atlas: content,
    limits: { prey: 4, herbs: 3, pile: 40, stock: 12, rationDays: 3, jumpCost: 10, drink: 10 },
    supply: () => answer,
    view: () => shown,
    vitals: () => vitals,
    subscribe: () => () => undefined,
  } as unknown as Play;
  return { play, view: shown };
}
const art = { portrait: () => {}, preview: () => {}, thing: () => {} };
/** Without the places where a long word may break. */
const render = (element: ReturnType<typeof createElement>) =>
  renderToStaticMarkup(createElement(CatArtContext, { value: art as never }, element)).replaceAll(
    '\u00ad',
    '',
  );
const bag = (scene: Scene) => render(createElement(BagPanel, { ...playOf(scene), day: TODAY }));
const place = (id: string, scene: Scene = {}) =>
  render(createElement(PlacePanel, { ...playOf(scene), id, day: TODAY }));
const hud = (view: Partial<PlayView>) =>
  render(
    createElement(Hud, {
      ...playOf({ view }),
      bindings: DEFAULT_BINDINGS,
      minimap: false,
      isTaskFolded: false,
      onFoldTask: () => undefined,
    }),
  );

const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ ,/g, ',')
    .trim();
/** Buttons in order: what is read aloud, whether they work and why not. */
const buttonsOf = (html: string) =>
  [...html.matchAll(/<button([^>]*)>(.*?)<\/button>/g)].map(([, attributes = '', label = '']) => {
    const about = /aria-describedby="([^"]*)"/.exec(attributes)?.[1];
    const reason = about && new RegExp(`id="${about}"[^>]*>([^<]*)<`).exec(html)?.[1];
    if (about && !reason) throw new Error(`Missing description ${about}`);
    return [
      /aria-label="([^"]*)"/.exec(attributes)?.[1] ?? plain(label),
      attributes.includes('disabled=""') ? 'off' : 'on',
      ...(attributes.includes('data-first-focus') ? ['first'] : []),
      ...(reason ? [reason] : []),
    ];
  });

describe('the bag', () => {
  it('lists every piece with portions and age, and what can be done with it', () => {
    const html = bag({ view: { prey: [rabbit, old] } });
    const text = plain(html);
    expect(text).toContain('Beute 2/4 Stücke, 4 Portionen');
    expect(text).toContain('Kaninchen 3 Portionen, bis übermorgen');
    expect(text).toContain('Maus 1 Portion, verdirbt morgen früh');
    expect(html.match(/<svg/g)).toHaveLength(1);
    expect(buttonsOf(html)).toEqual([
      ['Fressen (1 Portion): Kaninchen', 'on'],
      ['Ablegen: Kaninchen', 'on'],
      ['Abgeben: Kaninchen', 'on'],
      ['Fressen (1 Portion): Maus', 'on'],
      ['Ablegen: Maus', 'on'],
      ['Abgeben: Maus', 'on'],
      // Enter never eats by accident.
      ['Schließen', 'on', 'first'],
    ]);
  });

  it('hands in only at the pile and says why not', () => {
    const answers = (scene: Scene) =>
      buttonsOf(bag({ ...scene, view: { prey: [rabbit], ...scene.view } })).slice(2);
    const away = 'Zu weit entfernt. Abgeben kannst du am Frischbeutehaufen.';
    expect(answers({ supply: { atPile: false } })[0]).toEqual(['Abgeben: Kaninchen', 'off', away]);
    expect(answers({ view: { pile: 40 } })[0]).toEqual([
      'Abgeben: Kaninchen',
      'off',
      'Der Haufen ist voll.',
    ]);
    // Outside the camp nobody expects it.
    expect(answers({ view: { zone: 'oak' }, supply: { atPile: false } })).toEqual([
      ['Schließen', 'on', 'first'],
    ]);
  });

  it('gives a hint while it is empty and names herbs', () => {
    const empty = plain(bag({}));
    expect(empty).toContain('Du trägst keine Beute.');
    expect(empty).toContain('Von der Jagd kannst du bis zu 4 Stücke mitbringen.');
    expect(empty).toContain('Du trägst keine Kräuter.');
    const herbs = plain(bag({ view: { herbs: [herb('herb/1'), herb('herb/2')] } }));
    expect(herbs).toContain('Kräuter 2/3 Bündel Schafgarbe Schafgarbe Im Heilerbau');
  });
});

describe('the pile', () => {
  it('says what is there, who has eaten and what the next meal may bring', () => {
    const text = plain(place('pile'));
    expect(text).toContain('14 Portionen · knapp Heute versorgt: 5/16');
    expect(text).toContain(
      'Schätzung für heute Abend: 20 Portionen für 11 Katzen. Davon noch unterwegs: ' +
        '6 Portionen. Danach bleiben etwa 9 Portionen.',
    );
  });

  it.each<[string, Partial<Supply['forecast']>, string]>([
    [
      'too little',
      { stock: 8, coming: 0 },
      'Schätzung für heute Abend: 8 Portionen für 11 Katzen. Es fehlen etwa 3 Portionen.',
    ],
    ['one missing', { stock: 10 }, 'Es fehlt etwa 1 Portion.'],
    ['just enough', { stock: 11 }, 'Danach bleibt nichts übrig.'],
    ['one left', { stock: 12 }, 'Danach bleibt etwa 1 Portion.'],
    ['nobody hungry', { hungry: 0 }, 'Für heute Abend sind schon alle versorgt.'],
    ['noon', { meal: 'noon', hungry: 1 }, 'Schätzung für heute Mittag: 20 Portionen für 1 Katze.'],
    ['tomorrow', { meal: 'noon', day: TODAY + 1 }, 'Schätzung für morgen Mittag:'],
    ['help', { emergency: true }, 'Eine Notjagd ist unterwegs.'],
  ])('looks ahead: %s', (_, changes, expected) => {
    expect(plain(place('pile', { supply: { forecast: changes } }))).toContain(expected);
  });

  it('starts with handing in everything, or on the way out', () => {
    expect(buttonsOf(place('pile', { view: { prey: [rabbit, old] } }))).toEqual([
      ['Fressen (1 Portion)', 'on'],
      ['Abgeben: Kaninchen', 'on'],
      ['Abgeben: Maus', 'on'],
      ['Alles ablegen', 'on', 'first'],
      ['Schließen', 'on', 'first'],
    ]);
    // A single piece needs no list.
    expect(buttonsOf(place('pile', { view: { prey: [rabbit] } }))).toHaveLength(3);
    expect(buttonsOf(place('pile'))).toEqual([
      ['Fressen (1 Portion)', 'on'],
      ['Alles ablegen', 'off', 'Du trägst keine Beute.'],
      ['Schließen', 'on', 'first'],
    ]);
    const lead = { zone: 'sand', prey: 'mouse', pos: { x: 36.5, y: 28.5 } } as const;
    expect(buttonsOf(place('pile', { view: { lead } }))).toContainEqual([
      'Alles ablegen',
      'off',
      'Du trägst keine Beute. Der Pfeil zeigt dir, wo du welche findest.',
    ]);
    const full = place('pile', { view: { prey: [rabbit], pile: 40 } });
    expect(buttonsOf(full)).toContainEqual(['Alles ablegen', 'off', 'Der Haufen ist voll.']);
  });

  it('takes only pieces that still fit, and says how much room is left', () => {
    const view = { prey: [rabbit, old], pile: 38 };
    const room = 'Auf dem Haufen ist nur noch Platz für 2 Portionen.';
    const pile = place('pile', { view });
    expect(buttonsOf(pile).slice(1)).toEqual([
      ['Abgeben: Kaninchen', 'off', room],
      ['Abgeben: Maus', 'on'],
      ['Alles ablegen', 'on', 'first'],
      ['Schließen', 'on', 'first'],
    ]);
    expect(plain(pile).split(room)).toHaveLength(2);
    expect(buttonsOf(bag({ view })).filter(([name]) => name?.startsWith('Abgeben'))).toEqual([
      ['Abgeben: Kaninchen', 'off', room],
      ['Abgeben: Maus', 'on'],
    ]);
    // With room for all of them nobody needs to know.
    const roomy = { prey: [rabbit, old], pile: 37 };
    expect(plain(place('pile', { view: roomy }))).not.toContain('Platz');
    expect(plain(bag({ view: roomy }))).not.toContain('Platz');
  });

  it('refuses everything if not even the smallest piece fits', () => {
    const prey = [rabbit, { ...rabbit, id: 'prey/3', remainingPortions: 2 }];
    const room = 'Auf dem Haufen ist nur noch Platz für 1 Portion.';
    const pile = place('pile', { view: { prey, pile: 39 } });
    expect(buttonsOf(pile).slice(1)).toEqual([
      ['Abgeben: Kaninchen', 'off', room],
      ['Abgeben: Kaninchen', 'off', room],
      ['Alles ablegen', 'off', room],
      ['Schließen', 'on', 'first'],
    ]);
    // Once, in the foot.
    expect(plain(pile).split(room)).toHaveLength(2);
    const single = place('pile', { view: { prey: [rabbit], pile: 39 } });
    expect(buttonsOf(single)).toContainEqual(['Alles ablegen', 'off', room]);
  });

  it('offers no meal while it is empty', () => {
    const html = place('pile', { view: { pile: 0 }, supply: { oldest: undefined } });
    expect(plain(html)).toContain('Der Haufen ist leer.');
    expect(buttonsOf(html).map(([label]) => label)).not.toContain('Fressen (1 Portion)');
  });
});

describe('the den of the healer', () => {
  it('takes herbs until the stock is full', () => {
    const herbs = [herb('herb/1')];
    const html = place('healerDen', { view: { herbs } });
    expect(plain(html)).toContain('Kräutervorrat: 5/12 Bündel');
    expect(buttonsOf(html)[0]).toEqual(['Kräuter abgeben', 'on', 'first']);
    expect(buttonsOf(place('healerDen'))[0]).toEqual([
      'Kräuter abgeben',
      'off',
      'Du trägst keine Kräuter.',
    ]);
    const full = place('healerDen', { view: { herbs }, supply: { herbs: 12 } });
    expect(buttonsOf(full)[0]).toEqual(['Kräuter abgeben', 'off', 'Der Vorrat ist voll.']);
  });

  it('gives a ration in distress and explains itself otherwise', () => {
    const help = place('healerDen', { supply: { ration: { ok: true } } });
    expect(buttonsOf(help)[0]).toEqual([
      'Notration nehmen',
      'on',
      'Die Notration stillt den schlimmsten Hunger. ' +
        'Die nächste bekommst du frühestens in 3 Tagen.',
    ]);
    const told = (reason: 'notNeeded' | 'hasFood' | 'waiting') =>
      plain(place('healerDen', { supply: { ration: { ok: false, reason } } }));
    expect(told('notNeeded')).toContain('In größter Not bekommst du hier eine Notration.');
    expect(told('hasFood')).toContain('wenn du keine Beute trägst und der Haufen leer ist');
    expect(told('waiting')).toContain('Es gibt sie nur alle 3 Tage.');
  });
});

describe('the prompt in the world', () => {
  it.each<[string, Partial<PlayView>, string]>([
    ['prey', { target: 'prey/1', thing: 'rabbit' }, 'Kaninchen aufnehmen'],
    ['a herb', { target: 'yarrow1', thing: 'yarrow' }, 'Schafgarbe sammeln'],
    ['the pile', { target: 'pile' }, 'Frischbeutehaufen ansehen'],
    ['the pile with prey', { target: 'pile', prey: [rabbit] }, 'Beute abgeben'],
    ['the healer', { target: 'healerDen', prey: [rabbit] }, 'Heilerbau ansehen'],
    ['the healer with herbs', { target: 'healerDen', herbs: [herb('h')] }, 'Kräuter abgeben'],
  ])('says what happens: %s', (_, view, label) => {
    const buttons = buttonsOf(hud(view)).map(([name]) => name);
    expect(buttons.at(-1)).toBe(`E ${label}`);
    expect(buttons.slice(0, 3)).toEqual(['Karte', 'Beutel', 'Pause']);
  });
});

describe('the clock', () => {
  it('shows by itself that it stands', () => {
    const clock = (isHeld: boolean) =>
      /class="hud-time">(.*?)<\/p>/.exec(hud({ isHeld }))?.[1] ?? '';
    expect(plain(clock(true))).toMatch(/^Tag 6 \S+ 13:00 Die Uhr steht still\./);
    expect(clock(true)).toContain('class="clock-held"');
    expect(clock(false)).toContain('13:00');
    expect(clock(false)).not.toContain('clock-held');
  });
});

describe('the line that tells what has happened', () => {
  const linesOf = (view: Partial<PlayView>) =>
    [...hud(view).matchAll(/<p role="status" class="banner[^>]*>(.*?)<\/p>/g)].map(
      ([, line = '']) => line,
    );
  const rabbitTaken = { kind: 'prey', prey: 'rabbit', portions: 3 } as const;
  it.each<[string, Partial<PlayView>, string]>([
    ['prey', { note: rabbitTaken }, 'Kaninchen aufgenommen: 3 Portionen.'],
    ['a herb', { note: { kind: 'herb', herb: 'cobweb' } }, 'Spinnweben gesammelt.'],
    [
      'a full bag',
      { note: { kind: 'refused', reason: 'bagFull' } },
      'Dein Beutel ist voll. Friss etwas oder lege ein Stück ab.',
    ],
    [
      'enough herbs',
      { note: { kind: 'refused', reason: 'herbsFull' } },
      'Du trägst schon 3 Kräuterbündel.',
    ],
    ['too far', { note: { kind: 'refused', reason: 'tooFar' } }, 'Zu weit entfernt.'],
    [
      'an unknown place',
      { note: { kind: 'refused', reason: 'unknownPlace' } },
      'Unbekannter Ort. Geh näher heran.',
    ],
    [
      'a new day',
      { news: [{ kind: 'day', day: 7 }, { kind: 'emergency' }] },
      'Tag 7 beginnt. Den Tagesbericht findest du in der Pause.',
    ],
    [
      'spoiled prey',
      { news: [{ kind: 'spoiled', portions: 1 }] },
      'In deinem Beutel verdorben: 1 Portion.',
    ],
    [
      'an emergency',
      { news: [{ kind: 'emergency' }] },
      'Der Clan hungert. Eine Notjagd ist unterwegs.',
    ],
    ['hunters', { news: [{ kind: 'hunters', portions: 7 }] }, 'Die Jäger bringen 7 Portionen.'],
    ['little left', { news: [{ kind: 'low' }] }, 'Im Lager wird die Beute knapp.'],
    // What the player has just done matters more than what goes on in the clan.
    [
      'both at once',
      { note: rabbitTaken, news: [{ kind: 'low' }] },
      'Kaninchen aufgenommen: 3 Portionen.',
    ],
    [
      'danger first',
      { warning: [{ stat: 'hunger', threshold: 30 }] as never, note: rabbitTaken },
      'Dein Hungerwert ist auf 30 gesunken.',
    ],
  ])('names %s', (_, view, expected) => {
    // Above it stands how the game is saved, and below it what has been achieved.
    expect(linesOf(view).map(plain)).toEqual(['', expected, '']);
  });

  it('comes before the news of an achievement', () => {
    const [, , alone = ''] = linesOf({ zone: undefined as never, award: 'A05' });
    expect(plain(alone)).toMatch(/^Erfolg: Wächter des Waldes/);
    const both = linesOf({ zone: undefined as never, award: 'A05', note: rabbitTaken });
    expect(both.map(plain)).toEqual(['', 'Kaninchen aufgenommen: 3 Portionen.', '']);
  });

  it('carries the disk for the times when the note about saving has no room', () => {
    const [, usual = ''] = linesOf({ note: rabbitTaken });
    expect(usual).not.toContain('<svg');
    const [saving = '', other = ''] = linesOf({ save: 'pending', note: rabbitTaken });
    expect(plain(saving)).toBe('Wartet auf das Speichern …');
    expect(other).toContain('<svg');
    const [, , award = ''] = linesOf({ zone: undefined as never, save: 'pending', award: 'A05' });
    expect(award).toContain('<svg');
  });
});
