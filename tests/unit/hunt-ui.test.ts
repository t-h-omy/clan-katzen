import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { content } from '../../src/game/content/index.ts';
import { FEATURES } from '../../src/game/core/content.ts';
import { DEFAULT_BINDINGS } from '../../src/ui/bindings.ts';
import { AidsPanel, CoachPanel } from '../../src/ui/game/Aids.tsx';
import { Hud } from '../../src/ui/game/Hud.tsx';
import { PlacePanel } from '../../src/ui/game/PlacePanel.tsx';
import type { Hint, Note, Play, PlayView } from '../../src/ui/game/port.ts';
import { TouchControls } from '../../src/ui/game/TouchControls.tsx';
import { CatArtContext } from '../../src/ui/ports.ts';

/** Rendered once and never again, so nothing is waited for. */
vi.mock('../../src/ui/game/use-play.ts', () => ({
  useVitals: (play: Play) => play.vitals(),
  useBrief: (value: unknown) => value,
  useBriefs: (values?: readonly unknown[]) => values?.[0],
  useTurn: () => 0,
}));

const base = {
  zone: 'sand',
  known: FEATURES,
  prey: [],
  herbs: [],
  pile: 20,
  pileState: 'scarce',
  maxStamina: 100,
  quests: {},
  targets: 0,
  scent: 'off',
  smells: [],
  wind: 2,
  settings: { difficulty: 'normal', huntAssist: false, combatAssist: false, aimAssist: true },
} as unknown as PlayView;
const playWith = (changes: Partial<Play> = {}) =>
  ({
    atlas: content,
    limits: { prey: 4, herbs: 3, pile: 40, stock: 12, rationDays: 3, jumpCost: 10, drink: 10 },
    vitals: () => ({
      ...{ name: 'Mondpfote', hp: 100, stamina: 80, hunger: 90, energy: 100, day: 1 },
      ...{ minuteOfDay: 780, season: 'newleaf', weather: 'clear' },
    }),
    ...changes,
  }) as unknown as Play;
const art = { portrait: () => {}, preview: () => {}, thing: () => {} };
const render = (element: ReturnType<typeof createElement>) =>
  renderToStaticMarkup(createElement(CatArtContext, { value: art as never }, element));
const hud = (view: Partial<PlayView>) =>
  render(
    createElement(Hud, {
      play: playWith(),
      view: { ...base, ...view },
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
    .replace(/ ([,:])/g, '$1')
    .trim();
/** Name, class and state of every button. */
const buttonsOf = (html: string) =>
  [...html.matchAll(/<button([^>]*)>(.*?)<\/button>/g)].map(([, attributes = '', label = '']) => ({
    name: /aria-label="([^"]*)"/.exec(attributes)?.[1] ?? plain(label),
    text: plain(label),
    isLit: /class="[^"]*\blit\b/.test(attributes),
    isOn: attributes.includes('aria-pressed="true"'),
    isLocked: attributes.includes('aria-disabled="true"'),
    isOff: attributes.includes('disabled=""'),
  }));

describe('the prompt for a jump', () => {
  const last = (view: Partial<PlayView>) => buttonsOf(hud(view)).at(-1);

  it('comes with prey in reach and names its price', () => {
    expect(last({ quarry: 'mouse' })).toMatchObject({
      name: 'Leertaste Maus anspringen · 10 Ausdauer',
      isLocked: false,
    });
    expect(last({})?.name).toBe('Pause');
  });

  it('says why the cat cannot jump', () => {
    expect(last({ quarry: 'mouse', jumpLock: 'tired' })).toMatchObject({
      name: 'Leertaste Du brauchst 10 Ausdauer.',
      isLocked: true,
    });
    expect(last({ quarry: 'mouse', jumpLock: 'exhausted' })?.name).toBe(
      'Leertaste Du bist zu müde zum Springen.',
    );
    // Without prey nobody asks.
    expect(last({ jumpLock: 'tired' })?.name).toBe('Pause');
  });

  it('stands above the one for a cat or a thing, so that both can be pressed', () => {
    const names = buttonsOf(hud({ quarry: 'mouse', target: 'birch' })).map(({ name }) => name);
    expect(names.slice(-2)).toEqual([
      'Leertaste Maus anspringen · 10 Ausdauer',
      'E Mit Birkenfeder sprechen',
    ]);
  });

  it('leaves the small screen to the lit paw', () => {
    const buttons = buttonsOf(hud({ quarry: 'mouse', touch: true }));
    expect(buttons.some(({ name }) => name.includes('anspringen'))).toBe(false);
    expect(buttons.find(({ name }) => name.startsWith('Springen'))).toMatchObject({ isLit: true });
  });
});

describe('the nose', () => {
  const line = (view: Partial<PlayView>) =>
    /<p role="status" class="scents">(.*?)<\/p>/.exec(hud(view))?.[1] ?? '';

  it('names what it smells, each with the sign that it has in the world', () => {
    expect(line({})).toBe('');
    const both = line({ scent: 'on', smells: ['prey', 'herb'] });
    expect(plain(both)).toBe('Du riechst: Beute Kräuter');
    expect(both).toMatch(/icon dot.*icon leaf/);
    expect(plain(line({ scent: 'on', smells: [] }))).toBe('Hier riechst du nichts.');
    expect(line({ scent: 'rest', smells: ['prey'] })).toBe('');
  });
});

describe('the wind', () => {
  it('has an arrow and words for it', () => {
    const html = hud({ wind: 5 });
    expect(html).toContain('<span class="spoken">Der Wind weht nach Südwesten</span>');
    expect(html).toMatch(/icon wind"[^>]*><path [^>]*transform="rotate\(225 12 12\)"/);
  });
});

describe('the line about the hunt', () => {
  it.each<[Note, string]>([
    [{ kind: 'caught', prey: 'mouse', portions: 1, isLying: false }, 'Maus gefangen: 1 Portion.'],
    [
      { kind: 'caught', prey: 'mouse', portions: 1, isLying: true },
      'Maus gefangen: 1 Portion. Beutel voll.',
    ],
    [{ kind: 'missed' }, 'Daneben.'],
    [{ kind: 'refused', reason: 'tired' }, 'Du brauchst 10 Ausdauer.'],
    [{ kind: 'refused', reason: 'exhausted' }, 'Du bist zu müde zum Springen.'],
    [{ kind: 'refused', reason: 'foreign' }, 'Das ist fremdes Territorium.'],
    [{ kind: 'refused', reason: 'busy' }, 'Warte, bis du wieder stehst.'],
    [{ kind: 'refused', reason: 'noseTired' }, 'Deine Nase braucht einen Moment Ruhe.'],
    [{ kind: 'drinking' }, 'Du trinkst. Bleib kurz stehen.'],
    [{ kind: 'drank', stamina: 9.6 }, 'Das tut gut: 10 Ausdauer zurück.'],
    [{ kind: 'drank', stamina: 0 }, 'Das tut gut.'],
    [{ kind: 'refused', reason: 'notDrunk' }, 'Du bist zu früh weitergegangen.'],
  ])('%j', (note, expected) => {
    // The note comes after the empty one about saving.
    const [, words = ''] = [
      ...hud({ note }).matchAll(/<p role="status" class="banner[^>]*>(.*?)<\/p>/g),
    ].map(([, html = '']) => plain(html));
    expect(words).toBe(expected);
  });
});

describe('the buttons for the thumb', () => {
  const thumbs = (view: Partial<PlayView>) =>
    buttonsOf(
      render(
        createElement(TouchControls, {
          play: playWith(),
          view: { ...base, ...view },
          pull: undefined,
        }),
      ),
    );

  it('are six, in the order of the guidelines', () => {
    expect(thumbs({}).map(({ name }) => name)).toEqual([
      'Wittern',
      'Sprinten',
      'Schleichen',
      'Anderes Ziel',
      'Springen',
      'Handeln',
    ]);
  });

  it('light up when there is something to do', () => {
    const lit = (view: Partial<PlayView>) =>
      thumbs(view).flatMap(({ name, isLit }) => (isLit ? [name] : []));
    expect(lit({})).toEqual([]);
    expect(lit({ quarry: 'mouse' })).toEqual(['Springen: Maus, 10 Ausdauer']);
    expect(lit({ target: 'birch' })).toEqual(['Handeln']);
    expect(lit({ quarry: 'mouse', jumpLock: 'tired' })).toEqual([]);
  });

  it('show the price of the jump, what is on and what has to wait', () => {
    const paw = thumbs({ quarry: 'mouse' })[4];
    expect(paw).toMatchObject({ text: '10', name: 'Springen: Maus, 10 Ausdauer' });
    expect(thumbs({})[4]).toMatchObject({ text: '', name: 'Springen' });
    // Locked, but it can be pressed to learn why.
    expect(thumbs({ jumpLock: 'tired' })[4]).toMatchObject({
      isLocked: true,
      isOff: false,
      name: 'Springen: Du brauchst 10 Ausdauer.',
    });
    expect(thumbs({ scent: 'rest' })[0]).toMatchObject({ isLocked: true, isOn: false });
    expect(thumbs({ scent: 'on' })[0]).toMatchObject({ isLocked: false, isOn: true });
    expect(thumbs({ targets: 1 })[3]?.isOff).toBe(true);
    expect(thumbs({ targets: 2 })[3]?.isOff).toBe(false);
  });
});

describe('the mentor after three misses', () => {
  const coach = (hint: Partial<Hint>, view: Partial<PlayView> = {}) => {
    const play = playWith({
      hint: () => ({
        npc: 'birch',
        isAgain: false,
        isGone: false,
        bearing: 6,
        distance: 3,
        ...hint,
      }),
    });
    return render(createElement(CoachPanel, { play, view: { ...base, ...view } }));
  };

  it('tells where the prey is, or where the next one comes', () => {
    const words = (hint: Partial<Hint>) => plain(coach(hint)).replaceAll('\u00a0', ' ');
    expect(words({})).toContain('Birkenfeder');
    expect(words({})).toContain('Die Maus sitzt im Westen, 3 Felder von dir.');
    expect(words({ distance: 1 })).toContain('Die Maus sitzt ganz nah im Westen.');
    expect(words({ isGone: true, bearing: 0, distance: 9 })).toContain(
      'Gleich kommt eine neue: im Norden, 9 Felder von dir.',
    );
    expect(words({ isGone: true, distance: 1 })).toContain('ganz nah im Westen.');
    expect(words({})).toContain('Dreimal daneben');
    expect(words({ isAgain: true })).toContain('Nicht aufgeben.');
    expect(words({ isAgain: true })).not.toContain('Dreimal');
  });

  it('offers the aid and leaves it to the player', () => {
    const box = (html: string) => /<input type="checkbox"([^>]*)>/.exec(html)?.[1] ?? 'missing';
    expect(box(coach({}))).not.toMatch(/checked|missing/);
    const settings = { ...base.settings, huntAssist: true };
    expect(box(coach({}, { settings }))).toContain('checked');
    expect(buttonsOf(coach({})).map(({ name }) => name)).toEqual(['Weiter']);
  });

  it('is read aloud with the panel', () => {
    const html = coach({});
    const [, about = ''] = /<dialog[^>]*aria-describedby="([^"]*)"/.exec(html) ?? [];
    for (const id of about.split(' ')) expect(html).toContain(`id="${id}"`);
    // What to do differently next time belongs to it.
    expect(about.split(' ')).toEqual(['coach-words', 'coach-where', 'coach-how']);
  });
});

it('the aids list only what has an effect in this version', () => {
  const html = render(createElement(AidsPanel, { play: playWith(), view: base }));
  expect(plain(html)).toMatch(/Jagd-Hilfe .* Zielhilfe /);
  expect(plain(html)).not.toContain('Kampf');
  expect(
    [...html.matchAll(/<input type="checkbox"([^>]*)>/g)].map(([, on]) => /checked/.test(on ?? '')),
  ).toEqual([false, true]);
});

it('the water says what it gives and when it does not', () => {
  const water = (isFresh: boolean, id = 'water') =>
    plain(
      render(
        createElement(PlacePanel, {
          play: playWith({ isWaterFresh: () => isFresh }),
          view: base,
          id,
          day: 1,
        }),
      ),
    ).replaceAll('\u00a0', ' ');
  expect(water(true)).toContain('geben dir 10 Ausdauer zurück.');
  expect(water(true)).toContain('Trinken Schließen');
  expect(water(false)).toContain('Du hast gerade erst getrunken.');
  // GDD §7 names the brook as well.
  expect(water(true, 'crossing')).toContain('Trinken Schließen');
});
