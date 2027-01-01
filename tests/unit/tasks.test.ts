import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { content } from '../../src/game/content/index.ts';
import type { Id } from '../../src/game/core/ids.ts';
import type { ZoneId } from '../../src/game/core/state.ts';
import type { QuestInstance } from '../../src/game/core/state.ts';
import type { Bindings } from '../../src/ui/bindings.ts';
import { DEFAULT_BINDINGS } from '../../src/ui/bindings.ts';
import { HelpPanel } from '../../src/ui/game/Help.tsx';
import { leadOf } from '../../src/ui/game/places.ts';
import type { Lead, Play, PlayView } from '../../src/ui/game/port.ts';
import type { Task } from '../../src/ui/game/tasks.ts';
import { hintOf, metText, objectivesSoFar, progressOf, taskOf } from '../../src/ui/game/tasks.ts';
import { sliceGame } from '../fixtures/game.ts';

const renamed: Bindings = {
  ...DEFAULT_BINDINGS,
  up: { code: 'KeyI', label: 'I' },
  interact: { code: 'KeyX', label: 'X' },
};

/** The first lesson at this step, with these objectives met. */
function lesson(stepIndex: number, met: Record<Id, number> = {}, status = 'active'): Task {
  const [def] = content.quests;
  const quest = sliceGame().quests['T01'];
  if (!def || !quest) throw new Error('no lesson');
  const objectives = { ...quest.objectives, ...met };
  return { def, quest: { ...quest, stepIndex, status, objectives } as QuestInstance };
}

describe('where the arrow leads', () => {
  const parts = (lead: Lead | undefined, via?: ZoneId, distance = 12) =>
    leadOf({ ...content }, { lead, via, distance });
  const words = (...of: Parameters<typeof parts>) => {
    const { place, far } = parts(...of);
    return (place + far).replace('\u00ad', '');
  };

  it('tells how far it is within the zone, apart from the name that may be cut', () => {
    expect(words({ zone: 'camp', place: 'pile' })).toBe('Frischbeutehaufen, 12\u00a0Felder');
    expect(parts({ zone: 'camp', place: 'pile' }).far).toBe(', 12\u00a0Felder');
    expect(words({ zone: 'camp', npc: 'birch' }, undefined, 2)).toBe('Birkenfeder, 2\u00a0Felder');
    expect(words({ zone: 'camp', npc: 'birch' }, undefined, 1)).toBe('Birkenfeder, ganz nah');
    expect(words(undefined)).toBe('');
  });

  it('names the zone of a goal behind the next passage, or else the way', () => {
    expect(words({ zone: 'camp', npc: 'birch' }, 'camp')).toBe('Birkenfeder, DonnerClan-Lager');
    expect(words({ zone: 'camp', npc: 'birch' }, 'sand')).toBe('Birkenfeder über Sandkuhle');
    expect(words({ zone: 'oak' }, 'oak')).toBe('Eichenwald, 12\u00a0Felder');
    expect(words({ zone: 'river' }, 'creek')).toBe('FlussClan-Grenze über Farnbach');
    expect(parts({ zone: 'river' }, 'creek').far).toBe('');
  });
});

describe('what a task says', () => {
  it('names the keys that are set, and none for thumbs', () => {
    expect(hintOf(lesson(0), DEFAULT_BINDINGS, false)).toBe('Lauf mit W, A, S und D durchs Lager.');
    expect(hintOf(lesson(0), renamed, false)).toBe('Lauf mit I, A, S und D durchs Lager.');
    expect(hintOf(lesson(0), renamed, true)).toBe(
      'Zieh den Stick unten links, um durchs Lager zu laufen.',
    );
    // The same words for both where no key is needed.
    expect(hintOf(lesson(1), renamed, true)).toBe(hintOf(lesson(1), renamed, false));
  });

  it('has a full sentence for every step of every quest and for its report', () => {
    for (const def of content.quests) {
      for (const touch of [false, true]) {
        const tell = (change: Partial<QuestInstance>) =>
          hintOf({ def, quest: { ...lesson(0).quest, ...change } }, DEFAULT_BINDINGS, touch);
        def.steps.forEach((_, stepIndex) => {
          expect(tell({ stepIndex })).toMatch(/^[^{}]+\.$/);
        });
        if (def.report) expect(tell({ status: 'ready' })).toMatch(/^[^{}]+\.$/);
      }
    }
  });

  it('leads to the report once everything is done', () => {
    const ready = lesson(2, { pile: 1, healerDen: 1, apprenticeDen: 1 }, 'ready');
    expect(hintOf(ready, DEFAULT_BINDINGS, false)).toMatch(/^Berichte Birkenfeder\./);
    expect(progressOf(ready)).toBeUndefined();
  });

  it('is found by its number and not without its story', () => {
    const { quest, def } = lesson(1);
    const atlas = content as unknown as Play['atlas'];
    expect(taskOf(atlas, { T01: quest }, 'T01')).toEqual({ quest, def });
    expect(taskOf(atlas, { T01: quest }, undefined)).toBeUndefined();
    expect(taskOf(atlas, {}, 'T01')).toBeUndefined();
    expect(taskOf(atlas, { T01: { ...quest, defId: 'T99' } }, 'T01')).toBeUndefined();
  });
});

describe('how far a task has come', () => {
  it('is a share of the way, nothing for a single deed, or a number of places', () => {
    expect(progressOf(lesson(0, { walk: 1000 }))).toEqual({ kind: 'share', share: 0.25 });
    expect(progressOf(lesson(0, { walk: 9000 }))).toEqual({ kind: 'share', share: 1 });
    expect(progressOf(lesson(1))).toBeUndefined();
    expect(progressOf(lesson(2))).toEqual({ kind: 'count', done: 0, of: 3 });
    expect(progressOf(lesson(2, { healerDen: 1, pile: 1 }))).toEqual({
      kind: 'count',
      done: 2,
      of: 3,
    });
  });

  it('is told in the moment something is done', () => {
    expect(metText(lesson(1), 'walk')).toBe('✓ Laufen');
    expect(metText(lesson(2), 'name')).toBe('✓ Mit Eschenstern sprechen');
    expect(metText(lesson(2, { healerDen: 1, pile: 1 }), 'pile').replace('\u00ad', '')).toBe(
      '✓ Frischbeutehaufen · 2/3',
    );
    expect(metText(lesson(2), 'nothing')).toBe('');
  });

  it('shows what is done and what is to do now, but nothing that comes later', () => {
    const lines = (task: Task) =>
      objectivesSoFar(task).map(({ objective, isMet }) => [objective.id, isMet]);
    expect(lines(lesson(0))).toEqual([['walk', false]]);
    // Even if the answer to the leader came early.
    expect(lines(lesson(0, { name: 1 }))).toEqual([['walk', false]]);
    expect(lines(lesson(2, { walk: 4000, name: 1, healerDen: 1 }))).toEqual([
      ['walk', true],
      ['name', true],
      ['pile', false],
      ['healerDen', true],
      ['apprenticeDen', false],
    ]);
    // Skipped on the way, for example after loading an old save.
    expect(lines(lesson(2)).map(([id]) => id)).toEqual(['pile', 'healerDen', 'apprenticeDen']);
  });
});

describe('help', () => {
  const pageFor = (touch: boolean, bindings = DEFAULT_BINDINGS) =>
    renderToStaticMarkup(
      createElement(HelpPanel, {
        play: { limits: { jumpCost: 10 } } as Play,
        view: { touch } as PlayView,
        bindings,
      }),
    );
  const topics = (html: string) =>
    [...html.matchAll(/<summary>(.*?)<\/summary>(.*?)<\/details>/g)].map(
      ([, title, body = '']) => ({ title, body }),
    );

  it('has the same topics for keys and for thumbs, each with something to read', () => {
    const [keys, touch] = [topics(pageFor(false)), topics(pageFor(true))];
    expect(keys).toHaveLength(12);
    expect(touch.map(({ title }) => title)).toEqual(keys.map(({ title }) => title));
    for (const { body } of [...keys, ...touch]) {
      expect(body).toMatch(/<p>.+<\/p>/);
      expect(body).not.toMatch(/[{}]/);
    }
  });

  it('names the keys that are set, and none for thumbs', () => {
    expect(pageFor(false, renamed)).toContain('drück X.');
    expect(pageFor(false, renamed)).toContain('Du läufst mit I, A, S und D');
    const touch = pageFor(true, renamed);
    for (const word of ['drück', 'Escape', 'Pfeiltasten', 'Klick', 'klick']) {
      expect(touch).not.toContain(word);
    }
  });
});
