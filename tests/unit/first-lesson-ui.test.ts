import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { content } from '../../src/game/content/index.ts';
import type { Feature } from '../../src/game/core/content.ts';
import { FEATURES } from '../../src/game/core/content.ts';
import type { QuestInstance } from '../../src/game/core/state.ts';
import { DEFAULT_BINDINGS } from '../../src/ui/bindings.ts';
import { Hud } from '../../src/ui/game/Hud.tsx';
import type { Play, PlayView } from '../../src/ui/game/port.ts';
import { CatArtContext } from '../../src/ui/ports.ts';
import { lessonAt } from '../fixtures/lesson.ts';

/** Rendered once and never again, so nothing is waited for. */
vi.mock('../../src/ui/game/use-play.ts', () => ({
  useVitals: (play: Play) => play.vitals(),
  useBrief: (value: unknown) => value,
  useBriefs: (values?: readonly unknown[]) => values?.[0],
  useTurn: () => 0,
}));

const play = {
  atlas: content,
  limits: { prey: 4, herbs: 3, pile: 40, stock: 12, rationDays: 3, jumpCost: 10, drink: 10 },
  vitals: () => ({
    ...{ name: 'Mondjunges', hp: 100, stamina: 80, hunger: 90, energy: 100, day: 1 },
    ...{ minuteOfDay: 780, season: 'newleaf', weather: 'clear' },
  }),
} as unknown as Play;
const ball = { zone: 'camp', prey: 'ball', pos: { x: 27.5, y: 20.5 } } as const;
const base = {
  ...{ zone: 'camp', followed: 'T01', lead: ball, bearing: 2, distance: 3 },
  ...{ prey: [], herbs: [], smells: [], targets: 0, scent: 'off', wind: 2 },
  ...{ pile: 20, pileState: 'scarce', maxStamina: 100 },
  settings: { difficulty: 'normal', huntAssist: false, combatAssist: false, aimAssist: true },
} as unknown as PlayView;
const KNOWN = {
  chase: ['move'],
  stalk: ['move', 'sneak'],
  pounce: ['move', 'sneak', 'act'],
  naming: ['move', 'sneak', 'act', 'interact'],
} as const satisfies Record<string, readonly Feature[]>;
/** The screen at this step of the first lesson, with so much of it done. */
const hud = (
  stage: keyof typeof KNOWN,
  view: Partial<PlayView> = {},
  met: Record<string, number> = {},
) => {
  const quest = structuredClone(lessonAt(stage).quests['T01']) as QuestInstance;
  Object.assign(quest.objectives, met);
  return renderToStaticMarkup(
    createElement(
      CatArtContext,
      { value: { portrait: () => {}, preview: () => {}, thing: () => {} } as never },
      createElement(Hud, {
        play,
        view: { ...base, quests: { T01: quest }, known: KNOWN[stage], ...view },
        bindings: DEFAULT_BINDINGS,
        minimap: true,
        isTaskFolded: false,
        onFoldTask: () => undefined,
      }),
    ),
  );
};
const spoken = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
/** Only what can be read on the screen. */
const words = (html: string) =>
  spoken(html.replace(/<(p|span) class="spoken">.*?<\/\1>/g, ' ').replace(/<kbd>.*?<\/kbd>/g, ' '));
const names = (html: string) =>
  [...html.matchAll(/<button[^>]*aria-label="([^"]*)"/g)].map(([, name]) => name);

describe('the screen of the first lesson', () => {
  it('has one short sentence and nothing else to read', () => {
    for (const touch of [false, true]) {
      for (const [stage, wanted] of [
        ['chase', 'move'],
        ['stalk', 'sneak'],
        ['pounce', 'act'],
      ] as const) {
        const html = hud(stage, { touch, wanted });
        const task = /<p role="status">(.*?)<\/p>/.exec(html)?.[1] ?? '';
        expect(task.split(' ').length, task).toBeLessThanOrEqual(9);
        const rest = words(html).replace(task.replace(/<[^>]+>/g, ''), '');
        expect(rest.split(' ').filter((word) => /\p{L}/u.test(word)).length, rest).toBeLessThan(4);
      }
    }
  });

  it('shows no values, no clock, no map and no bag until the cat has its name', () => {
    for (const stage of ['chase', 'stalk', 'pounce', 'naming'] as const) {
      const html = hud(stage);
      expect(names(html), stage).toEqual(['Pause']);
      expect(html).not.toContain('role="meter"');
      expect(html).toContain('class="hud first"');
      expect(html).not.toContain('Tag 1');
    }
    const all = hud('naming', { known: FEATURES });
    expect(names(all)).toEqual(expect.arrayContaining(['Karte', 'Beutel', 'Pause']));
    expect(all).toContain('role="meter"');
    expect(all).not.toContain('hud first');
  });

  it('keeps news of the clan and finds for later, but never a save that has failed', () => {
    const quiet = hud('chase', {
      news: [{ kind: 'dawn', day: 2 }],
      found: 'pile',
      save: 'saving',
    } as never);
    expect(quiet).toBe(hud('chase'));
    expect(spoken(hud('chase', { save: 'unsaved' }))).toContain('Nicht gespeichert');
  });

  it('counts hits with dots and time with a bar', () => {
    const dots = (html: string) => [
      html.split('class="step done"').length - 1,
      html.split('class="step"').length - 1,
    ];
    expect(dots(hud('chase'))).toEqual([0, 3]);
    expect(dots(hud('chase', {}, { chase: 2 }))).toEqual([2, 1]);
    expect(spoken(hud('chase', {}, { chase: 2 }))).toContain('2 von 3');
    expect(dots(hud('pounce', {}, { pounce: 1 }))).toEqual([1, 1]);
    const bar = hud('stalk', {}, { stalk: 500 });
    expect(dots(bar)).toEqual([0, 0]);
    expect(bar).toContain('class="bar" aria-hidden="true"><span style="transform:scaleX(0.5)"');
  });

  it('turns the arrow to the ball and says where it is to those who cannot see it', () => {
    const html = hud('chase', { bearing: 3 });
    expect(html).toMatch(/icon arrow"[^>]*><path [^>]*transform="rotate\(135 12 12\)"/);
    expect(spoken(html)).toContain('Moosball');
  });

  it('leaves the arrow to an own mark from the map, beside the name of that place', () => {
    const goal = { zone: 'camp', place: 'pile' } as const;
    const html = hud('chase', { goal, lead: goal, wanted: 'move', touch: true });
    const [, task = ''] = /<section class="task first"[^>]*>(.*?)<\/section>/.exec(html) ?? [];
    expect(task).toContain('Moosball');
    expect(task).not.toContain('icon arrow');
    expect(task).not.toContain('haufen');
    expect(html).not.toContain('class="hand"');
    expect(html).toMatch(/class="goal"[^>]*><svg class="icon arrow"/);
  });
});

describe('the keys of the first lesson', () => {
  const keys = (view: Partial<PlayView>, stage: keyof typeof KNOWN = 'chase') => {
    const hint = /<div class="key-hint"[^>]*>(.*?)<\/div>/.exec(hud(stage, view))?.[1] ?? '';
    return [...hint.matchAll(/<kbd>(.*?)<\/kbd>/g)].map(([, key]) => key);
  };

  it('are shown as they lie on the keyboard', () => {
    expect(keys({ wanted: 'move' })).toEqual(['↑', '←', '↓', '→', 'W', 'A', 'S', 'D']);
    expect(keys({ wanted: 'sneak' }, 'stalk')).toEqual(['C']);
    expect(keys({ wanted: 'scent' }, 'stalk')).toEqual(['Q']);
  });

  it('are not shown when nothing is asked for, on a phone and under a panel', () => {
    expect(keys({})).toEqual([]);
    expect(keys({ wanted: 'move', touch: true })).toEqual([]);
    expect(keys({ wanted: 'move', panel: 'pause' })).toEqual([]);
    expect(keys({ wanted: 'move', away: true })).toEqual([]);
    // These two have prompts of their own.
    expect(keys({ wanted: 'act', quarry: 'ball' }, 'pounce')).toEqual([]);
    expect(spoken(hud('pounce', { wanted: 'act', quarry: 'ball' }))).toMatch(
      /Leertaste Moosball anspringen$/,
    );
  });
});

describe('the fingers of the first lesson', () => {
  const touch = (stage: keyof typeof KNOWN, view: Partial<PlayView> = {}) =>
    hud(stage, { touch: true, ...view });
  const buttons = (html: string) => names(html).filter((name) => name !== 'Pause');

  it('get one button after the other', () => {
    expect(buttons(touch('chase'))).toEqual([]);
    expect(buttons(touch('stalk'))).toEqual(['Schleichen']);
    expect(buttons(touch('pounce'))).toEqual(['Schleichen', 'Springen']);
    expect(buttons(touch('naming'))).toEqual(['Schleichen', 'Springen', 'Handeln']);
    const all = buttons(touch('naming', { known: FEATURES }));
    expect(all).toEqual(expect.arrayContaining(['Wittern', 'Sprinten', 'Schleichen', 'Springen']));
  });

  it('can talk to a cat on the way, although nobody has taught it yet', () => {
    expect(buttons(touch('chase', { target: 'birch', targets: 1 }))).toEqual(['Handeln']);
  });

  it('see a hand that pulls the stick to where the arrow points', () => {
    const shift = (view: Partial<PlayView>) =>
      /class="hand" style="--x:(-?\d+)px;--y:(-?\d+)px"/.exec(touch('chase', view))?.slice(1);
    expect(shift({})).toBeUndefined();
    expect(shift({ wanted: 'move', bearing: 0 })).toEqual(['0', '-32']);
    expect(shift({ wanted: 'move', bearing: 2 })).toEqual(['32', '0']);
    expect(shift({ wanted: 'move', bearing: 5 })).toEqual(['-23', '23']);
  });

  it('see the name only beside the button that the lesson asks for', () => {
    const named = (html: string) =>
      [...html.matchAll(/class="name" aria-hidden="true">(.*?)</g)].map(([, name]) => name);
    expect(named(touch('pounce', { wanted: 'act', quarry: 'ball' }))).toEqual(['Springen']);
    expect(named(touch('stalk', { wanted: 'sneak' }))).toEqual(['Schleichen']);
    expect(named(touch('stalk', { wanted: 'move' }))).toEqual([]);
    const pounce = touch('pounce', { wanted: 'act', quarry: 'ball' });
    expect(pounce).toMatch(/class="act lit wanted"/);
    // To play costs nothing.
    expect(names(pounce)).toContain('Springen: Moosball');
    expect(pounce).not.toContain('class="cost"');
  });
});
