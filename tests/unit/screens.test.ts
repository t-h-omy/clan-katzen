import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFERENCES, readPreferences } from '../../src/app/preferences.ts';
import { parseRoute, ROUTES } from '../../src/app/routes.ts';
import type { Appearance } from '../../src/game/core/state.ts';
import { APPEARANCE_OPTIONS } from '../../src/game/core/state.ts';
import { lookText } from '../../src/ui/creator/look.ts';

describe('look texts', () => {
  it('name every option', () => {
    for (const [field, options] of Object.entries(APPEARANCE_OPTIONS)) {
      const labels = options.map((option) => lookText(field as keyof Appearance, option));
      expect(labels.every((label) => typeof label === 'string' && label !== '')).toBe(true);
      expect(new Set(labels).size).toBe(options.length);
    }
  });
});

describe('parseRoute', () => {
  it('reads every route and sends the rest to the menu', () => {
    for (const route of ROUTES) expect(parseRoute(`#/${route}`)).toBe(route);
    for (const hash of ['', '#', '#/', '#/nowhere', '#/new']) expect(parseRoute(hash)).toBe('menu');
  });
});

describe('readPreferences', () => {
  it.each([null, '', '{', '[]', '7', 'null'])('falls back for %j', (stored) => {
    expect(readPreferences(stored)).toEqual(DEFAULT_PREFERENCES);
  });

  it('shows everything until the player decides otherwise', () => {
    expect(DEFAULT_PREFERENCES).toMatchObject({ awards: true, minimap: true, taskFolded: false });
  });

  it('keeps good values next to damaged ones', () => {
    const stored = JSON.stringify({ scale: 150, motion: 'fast', contrast: 1, outline: true });
    expect(readPreferences(stored)).toEqual({ ...DEFAULT_PREFERENCES, scale: 150, outline: true });
  });

  it('knows three amounts of scent, and shows all of it at first', () => {
    const trail = (stored: unknown) => readPreferences(JSON.stringify({ trail: stored })).trail;
    expect([4, 6, 8].map(trail)).toEqual([4, 6, 8]);
    expect([undefined, 5, '4', 80].map(trail)).toEqual([8, 8, 8, 8]);
  });
});
