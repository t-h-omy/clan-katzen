import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CheckpointText, DeathPanel } from '../../src/ui/game/DeathPanel.tsx';
import type { Checkpoint, Play } from '../../src/ui/game/port.ts';

const MINUTE = 60_000;
const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const say = (checkpoint: Checkpoint | undefined) =>
  plain(renderToStaticMarkup(createElement(CheckpointText, { checkpoint })));

describe('way back after death', () => {
  it.each([
    [0, 'Seitdem hast du weniger als eine Minute gespielt.'],
    [MINUTE - 1, 'Seitdem hast du weniger als eine Minute gespielt.'],
    [MINUTE, 'Seitdem hast du etwa 1 min gespielt. Diese Zeit geht verloren.'],
    [12.9 * MINUTE, 'Seitdem hast du etwa 12 min gespielt. Diese Zeit geht verloren.'],
    [65 * MINUTE, 'Seitdem hast du etwa 1 h 5 min gespielt. Diese Zeit geht verloren.'],
  ])('names day, time, place and the %d ms that are lost', (lostMs, lost) => {
    expect(say({ revision: 3, day: 10, minuteOfDay: 365.5, zone: 'camp', lostMs })).toBe(
      `Dein letzter Speicherpunkt: Tag 10, 06:05 Uhr, DonnerClan-Lager. ${lost}`,
    );
  });

  it('names no lost time when another tab has saved', () => {
    expect(say({ revision: 4, day: 12, minuteOfDay: 420, zone: 'camp', lostMs: undefined })).toBe(
      'Dein letzter Speicherpunkt: Tag 12, 07:00 Uhr, DonnerClan-Lager. Er wurde in einem anderen Tab gespeichert.',
    );
  });

  it('promises nothing when the save cannot be loaded', () => {
    expect(say(undefined)).toBe(
      'Dein letzter Speicherpunkt lässt sich nicht laden. In deinen Spielständen siehst du, was noch da ist.',
    );
  });

  it('starts on the way back and offers the main menu second', () => {
    const html = renderToStaticMarkup(
      createElement(DeathPanel, {
        play: {} as Play,
        onLeave: () => undefined,
        onSlots: () => Promise.resolve(),
        onReload: () => Promise.resolve(true),
      }),
    );
    const buttons = [...html.matchAll(/<button([^>]*)>([^<]*)<\/button>/g)];
    expect(buttons.map(([, , label]) => label)).toEqual([
      'Letzten Speicherpunkt laden',
      'Zum Hauptmenü',
    ]);
    expect(buttons[0]?.[1]).toMatch(/class="primary".*data-first-focus/);
    expect(buttons[1]?.[1]).not.toMatch(/primary|data-first-focus/);
    expect(plain(html)).toContain('Dein Weg endet hier nicht.');
  });
});
