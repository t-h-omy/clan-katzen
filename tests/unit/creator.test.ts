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
    const draft = emptyDraft();
    expect(isDraftChanged(draft)).toBe(false);
    expect(isDraftChanged({ ...draft, name: 'Mond' })).toBe(true);
    expect(isDraftChanged({ ...draft, address: 'female' })).toBe(true);
    expect(
      isDraftChanged({ ...draft, appearance: { ...draft.appearance, rightEye: 'blue' } }),
    ).toBe(true);
    expect(
      isDraftChanged({
        ...draft,
        settings: { ...draft.settings, aimAssist: !draft.settings.aimAssist },
      }),
    ).toBe(true);
  });
});
