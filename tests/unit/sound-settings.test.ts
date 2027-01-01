import type { ReactElement } from 'react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFERENCES } from '../../src/app/preferences.ts';
import type { Volumes } from '../../src/game/core/sound.ts';
import { SilentNote, Slider } from '../../src/ui/parts.tsx';
import { SoundContext } from '../../src/ui/ports.ts';
import { Settings } from '../../src/ui/start/Settings.tsx';

const nothing = () => undefined;
const screen = (volumes: Volumes, isFailed = false) =>
  renderToStaticMarkup(
    createElement(
      SoundContext,
      { value: { isFailed, retry: nothing } },
      createElement(Settings, {
        preferences: { ...DEFAULT_PREFERENCES, volumes },
        onChange: nothing,
        onBack: nothing,
      }),
    ),
  );
const FAILED = 'Der Browser spielt gerade keinen Ton.';

describe('UI-03 the settings of the sound', () => {
  it('show every loudness with its name and its value', () => {
    const html = screen({ master: 70, music: 0, effects: 100, ambience: 35, isMuted: false });
    const sliders = [...html.matchAll(/<input type="range"[^>]*>/g)].map(([slider]) =>
      ['aria-label', 'aria-valuetext', 'value', 'min', 'max', 'step'].map(
        (name) => new RegExp(`${name}="([^"]*)"`).exec(slider)?.[1],
      ),
    );
    expect(sliders).toEqual([
      ['Gesamt', '70 %', '70', '0', '100', '5'],
      ['Musik', '0 %', '0', '0', '100', '5'],
      ['Geräusche', '100 %', '100', '0', '100', '5'],
      ['Umgebung', '35 %', '35', '0', '100', '5'],
    ]);
    expect(html).toContain('<h2>Klang</h2>');
    expect(html).not.toContain(FAILED);
  });

  it('say that nothing depends on it, and keep the values while it is mute', () => {
    const { volumes } = DEFAULT_PREFERENCES;
    const muteOf = (html: string) =>
      /<label[^>]*>(?:(?!<\/label>).)*Stumm.*?<\/label>/.exec(html)?.[0];
    expect(muteOf(screen(volumes))).not.toContain('checked');
    const mute = screen({ ...volumes, isMuted: true });
    expect(muteOf(mute)).toContain('checked');
    expect(mute).toContain('Alles Wichtige ist auch ohne Ton zu sehen.');
    expect(mute).toContain('aria-valuetext="90 %"');
  });

  it('offer another try only where the browser has refused', () => {
    expect(screen(DEFAULT_PREFERENCES.volumes, true)).toContain(FAILED);
    expect(screen(DEFAULT_PREFERENCES.volumes, true)).toContain('Ton noch einmal starten');
    // Outside of the app there is no sound to start.
    expect(renderToStaticMarkup(createElement(SilentNote))).toBe('');
  });

  it('give the new value as a number, and the old one back when a finger only scrolls', () => {
    const given: number[] = [];
    const onChange = (value: number) => given.push(value);
    let slider: ReactElement | undefined;
    const Around = () => (slider = Slider({ label: 'Musik', value: 40, onChange }));
    renderToStaticMarkup(createElement(Around));
    const { children } = slider?.props as { children: { props: Record<string, unknown> }[] };
    const on = (name: string) => children[2]?.props[name] as (event: unknown) => void;
    on('onPointerDown')({});
    on('onChange')({ target: { valueAsNumber: 45 } });
    expect(given).toEqual([45]);
    on('onPointerCancel')({});
    expect(given).toEqual([45, 40]);
  });
});
