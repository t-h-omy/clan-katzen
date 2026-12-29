import { describe, expect, it } from 'vitest';
import {
  DEFAULT_APPEARANCE,
  emptyDraft,
  isAppearance,
  parseName,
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
