import { text } from '../../game/content/de.ts';
import { BUSES } from '../../game/core/sound.ts';
import { Choices, Screen, SilentNote, Slider, Toggle } from '../parts.tsx';
import type { Preferences } from '../ports.ts';
import { HOLDS, MOTIONS, SCALES, TRAILS, ZOOMS } from '../ports.ts';
import { KeyBindings } from './KeyBindings.tsx';

export function Settings({
  preferences,
  onChange,
  onBack,
}: {
  preferences: Preferences;
  onChange: (change: Partial<Preferences>) => void;
  onBack: () => void;
}) {
  const { volumes } = preferences;
  return (
    <Screen
      title={text('settings.title')}
      footer={
        <button type="button" onClick={onBack}>
          {text('common.back')}
        </button>
      }
    >
      <p>{text('settings.device')}</p>
      <h2>{text('settings.view')}</h2>
      <Choices
        legend={text('settings.scale')}
        choices={SCALES.map((value) => ({
          value,
          label: text('settings.scaleValue', { percent: value }),
        }))}
        value={preferences.scale}
        onChange={(scale) => {
          onChange({ scale });
        }}
      />
      <Choices
        legend={text('settings.motion')}
        choices={MOTIONS.map((value) => ({ value, label: text(`settings.motion.${value}`) }))}
        value={preferences.motion}
        onChange={(motion) => {
          onChange({ motion });
        }}
      />
      <Choices
        legend={text('settings.zoom')}
        choices={ZOOMS.map((value) => ({ value, label: text(`settings.zoom.${value}`) }))}
        value={preferences.zoom}
        onChange={(zoom) => {
          onChange({ zoom });
        }}
      />
      <Choices
        legend={text('settings.trail')}
        choices={TRAILS.map((value) => ({ value, label: text(`settings.trail.${value}`) }))}
        value={preferences.trail}
        onChange={(trail) => {
          onChange({ trail });
        }}
      />
      <div className="options card">
        <Toggle
          label={text('settings.contrast')}
          hint={text('settings.contrast.text')}
          checked={preferences.contrast}
          onChange={(contrast) => {
            onChange({ contrast });
          }}
        />
        <Toggle
          label={text('settings.outline')}
          hint={text('settings.outline.text')}
          checked={preferences.outline}
          onChange={(outline) => {
            onChange({ outline });
          }}
        />
        <Toggle
          label={text('settings.minimap')}
          hint={text('settings.minimap.text')}
          checked={preferences.minimap}
          onChange={(minimap) => {
            onChange({ minimap });
          }}
        />
        <Toggle
          label={text('settings.awards')}
          hint={text('settings.awards.text')}
          checked={preferences.awards}
          onChange={(awards) => {
            onChange({ awards });
          }}
        />
      </div>
      <h2>{text('settings.sound')}</h2>
      <SilentNote />
      <div className="options card">
        <Toggle
          label={text('settings.muted')}
          hint={text('settings.muted.text')}
          checked={volumes.isMuted}
          onChange={(isMuted) => {
            onChange({ volumes: { ...volumes, isMuted } });
          }}
        />
        {(['master', ...BUSES] as const).map((bus) => (
          <Slider
            key={bus}
            label={text(`settings.volume.${bus}`)}
            value={volumes[bus]}
            onChange={(percent) => {
              onChange({ volumes: { ...volumes, [bus]: percent } });
            }}
          />
        ))}
      </div>
      <h2>{text('settings.controls')}</h2>
      {(['sprint', 'sneak'] as const).map((action) => (
        <Choices
          key={action}
          legend={text(`settings.${action}`)}
          choices={HOLDS.map((value) => ({ value, label: text(`settings.hold.${value}`) }))}
          value={preferences[action]}
          onChange={(value) => {
            onChange({ [action]: value });
          }}
        />
      ))}
      <KeyBindings
        bindings={preferences.bindings}
        onChange={(bindings) => {
          onChange({ bindings });
        }}
      />
    </Screen>
  );
}
