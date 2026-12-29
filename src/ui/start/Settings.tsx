import { text } from '../../game/content/de.ts';
import { Choices, Screen, Toggle } from '../parts.tsx';
import type { Preferences } from '../ports.ts';
import { MOTIONS, SCALES } from '../ports.ts';

export function Settings({
  preferences,
  onChange,
  onBack,
}: {
  preferences: Preferences;
  onChange: (change: Partial<Preferences>) => void;
  onBack: () => void;
}) {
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
      </div>
    </Screen>
  );
}
