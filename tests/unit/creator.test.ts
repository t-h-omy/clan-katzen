import { describe, expect, it } from 'vitest';
import { createRoll } from '../../src/app/random.ts';
import { CAST_NAMES, PREFIXES } from '../../src/game/content/names.ts';
import {
  DEFAULT_APPEARANCE,
  emptyDraft,
  isAppearance,
  isCoatVisible,
  isDraftChanged,
  parseName,
  rollAppearance,
  rollPrefix,
  suggestedDraft,
  withVisibleCoat,
} from '../../src/game/core/creator.ts';

describe('parseName', () => {
  it.each([
    ['Mond', 'Mondpfote'],
    ['  mond ', 'Mondpfote'],
    ['MondPFOTE', 'Mondpfote'],
    ['Nebel pfote', 'Nebelpfote'],
    ['a\u0308hre', 'Ährepfote'],
    ['ßa', 'ẞapfote'],
    ['A'.repeat(16), `${'A'.repeat(16)}pfote`],
  ])('turns %j into %s', (input, fullName) => {
    expect(parseName(input, [])).toMatchObject({ ok: true, fullName });
  });

  it.each([
    ['', 'length'],
    ['pfote', 'length'],
    ['M', 'length'],
    ['A'.repeat(17), 'length'],
    ['Mond1', 'letters'],
    ['<b>', 'letters'],
    ['Mond\u0000', 'control'],
    ['Mondpfotepfote', 'doubleSuffix'],
  ])('rejects %j as %s', (input, problem) => {
    expect(parseName(input, [])).toEqual({ ok: false, problem });
  });

  it('compares full names without case', () => {
    expect(parseName('mond', ['MONDPFOTE'])).toEqual({ ok: false, problem: 'taken' });
    expect(parseName('mond', ['Mondfell'])).toMatchObject({ ok: true });
  });
});

describe('creator draft', () => {
  it('starts with independent, valid defaults', () => {
    const draft = emptyDraft();
    draft.appearance.body = 'slim';
    expect(emptyDraft().appearance.body).toBe('standard');
    expect(isAppearance(draft.appearance)).toBe(true);
  });

  it('suggests a name of its own each time and leaves the rest as it is', () => {
    const roll = createRoll(7);
    const drafts = Array.from({ length: 40 }, () => suggestedDraft(PREFIXES, CAST_NAMES, roll));
    for (const draft of drafts) {
      expect(parseName(draft.name, CAST_NAMES).ok).toBe(true);
      expect({ ...draft, name: '' }).toEqual(emptyDraft());
    }
    expect(new Set(drafts.map(({ name }) => name)).size).toBeGreaterThan(10);
  });

  it('makes a pattern visible and changes nothing else', () => {
    const look = { ...DEFAULT_APPEARANCE, pattern: 'tabby', patternColor: 'gray' } as const;
    expect(isCoatVisible(look)).toBe(false);
    expect(withVisibleCoat(look)).toEqual({ ...look, patternColor: 'black' });
    const fine = { ...look, patternColor: 'ginger' } as const;
    expect(withVisibleCoat(fine)).toEqual(fine);
    // Without a pattern its color waits for the next one.
    const solid = { ...look, pattern: 'solid' } as const;
    expect(withVisibleCoat(solid)).toEqual(solid);
  });

  it('rejects unknown, missing and extra appearance fields', () => {
    expect(isAppearance({ ...DEFAULT_APPEARANCE, body: 'huge' })).toBe(false);
    expect(isAppearance({ ...DEFAULT_APPEARANCE, patternColor: 'tortoiseshell' })).toBe(false);
    expect(isAppearance({ ...DEFAULT_APPEARANCE, hat: 'red' })).toBe(false);
    expect(isAppearance({ baseColor: 'gray' })).toBe(false);
    expect(isAppearance(null)).toBe(false);
  });
});

describe('rolls', () => {
  it('only gives valid, visible looks and reaches many of them', () => {
    const roll = createRoll(7);
    const looks = Array.from({ length: 500 }, () => rollAppearance(roll));
    expect(looks.every((look) => isAppearance(look) && isCoatVisible(look))).toBe(true);
    expect(new Set(looks.map((look) => JSON.stringify(look))).size).toBeGreaterThan(400);
  });

  it('gives usable names and never the current one', () => {
    const roll = createRoll(7);
    let name = '';
    for (let index = 0; index < 200; index += 1) {
      const next = rollPrefix(PREFIXES, name, CAST_NAMES, roll);
      expect(next).not.toBe(name);
      expect(parseName(next, CAST_NAMES).ok).toBe(true);
      name = next;
    }
  });

  it('repeats with the same seed', () => {
    expect(rollAppearance(createRoll(3))).toEqual(rollAppearance(createRoll(3)));
  });
});

describe('isDraftChanged', () => {
  it('sees every kind of change', () => {
    const start = { ...emptyDraft(), name: 'Nebel' };
    const isChanged = (part: Partial<typeof start>) => isDraftChanged({ ...start, ...part }, start);
    expect(isChanged({})).toBe(false);
    expect(isChanged({ name: 'Mond' })).toBe(true);
    expect(isChanged({ name: '' })).toBe(true);
    expect(isChanged({ address: 'female' })).toBe(true);
    expect(isChanged({ appearance: { ...start.appearance, rightEye: 'blue' } })).toBe(true);
    const aimAssist = !start.settings.aimAssist;
    expect(isChanged({ settings: { ...start.settings, aimAssist } })).toBe(true);
  });
});
