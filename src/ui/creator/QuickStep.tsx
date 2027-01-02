import { useRef, useState } from 'react';
import { text } from '../../game/content/de.ts';
import { CAST_NAMES, PREFIXES } from '../../game/content/names.ts';
import {
  isCoatVisible,
  parseName,
  rollAppearance,
  rollPrefix,
  withVisibleCoat,
} from '../../game/core/creator.ts';
import type { Appearance } from '../../game/core/state.ts';
import { APPEARANCE_OPTIONS } from '../../game/core/state.ts';
import { Cat, useCatArt } from '../cat.tsx';
import type { Choice } from '../parts.tsx';
import { Icon } from '../game/icons.tsx';
import { Choices, Screen, Swatch } from '../parts.tsx';
import { lookText } from './look.ts';
import { NameField } from './NameField.tsx';
import { PreviewStage, usePreviewView } from './Preview.tsx';
import { SaveTrouble } from './SaveTrouble.tsx';
import type { CreatorProps } from './steps.ts';

/** One row of pictures. Only the chosen one is named, the others are read aloud. */
function Row<T extends string>({
  name,
  value,
  choices,
  onChange,
}: {
  name: string;
  value: T;
  choices: readonly Choice<T>[];
  onChange: (value: T) => void;
}) {
  const chosen = choices.find((choice) => choice.value === value)?.label;
  return (
    <Choices
      kind="picture"
      legend={
        <>
          {name}
          <span className="chosen" aria-hidden="true">
            {chosen}
          </span>
        </>
      }
      choices={choices}
      value={value}
      onChange={onChange}
    />
  );
}

/**
 * The short way into the game. The cat has a look and a name already, so the big button can
 * be pressed at once. Whoever wants to choose more finds it behind another one.
 */
export function QuickStep({
  draft,
  target,
  guest,
  roll,
  saving,
  problem,
  onChange,
  onStep,
  onBack,
  onChooseSlot,
  onBegin,
}: CreatorProps) {
  const art = useCatArt();
  const [view] = usePreviewView();
  const [attempts, setAttempts] = useState(0);
  const nameInput = useRef<HTMLInputElement>(null);
  const go = useRef<HTMLButtonElement>(null);
  const look = draft.appearance;
  const name = parseName(draft.name, CAST_NAMES);
  const wear = (change: Partial<Appearance>) => {
    onChange({ appearance: withVisibleCoat({ ...look, ...change }) });
  };
  const begin = () => {
    if (!name.ok) {
      setAttempts((count) => count + 1);
      nameInput.current?.focus();
    } else if (isCoatVisible(look)) onBegin();
    else onStep('fur');
  };
  return (
    <Screen
      className="quick"
      title={text('creator.catTitle')}
      footer={
        <>
          <button type="button" disabled={saving} onClick={onBack}>
            {text('common.back')}
          </button>
          <button ref={go} type="button" className="primary go" disabled={saving} onClick={begin}>
            {text(saving ? 'creator.saving' : problem ? 'common.retry' : 'creator.go')}
          </button>
        </>
      }
    >
      <SaveTrouble problem={problem} onChooseSlot={onChooseSlot} />
      {target.status !== 'empty' && (
        <p className="note">{text('creator.replaces', { slot: target.slotId })}</p>
      )}
      <div className="quick-grid">
        <div className="quick-cat">
          <PreviewStage look={look} view={view} />
          <NameField
            label={text('creator.tab.name')}
            name={draft.name}
            result={name}
            attempts={attempts}
            input={nameInput}
            onChange={(next) => {
              onChange({ name: next });
            }}
            onRoll={() => {
              onChange({ name: rollPrefix(PREFIXES, draft.name, CAST_NAMES, roll) });
            }}
            onEnter={() => {
              go.current?.focus();
            }}
          >
            <p className="spoken" aria-live="polite">
              {name.ok ? text('creator.fullName', { name: name.fullName }) : text('creator.noName')}
            </p>
          </NameField>
        </div>
        <div className="quick-look">
          <Row
            name={text('creator.tab.fur')}
            value={look.baseColor}
            choices={APPEARANCE_OPTIONS.baseColor.map((value) => ({
              value,
              label: lookText('baseColor', value),
              picture: <Swatch background={art.fur(value)} />,
            }))}
            onChange={(baseColor) => {
              wear({ baseColor });
            }}
          />
          <Row
            name={text('look.pattern')}
            value={look.pattern}
            choices={APPEARANCE_OPTIONS.pattern.map((value) => ({
              value,
              label: lookText('pattern', value),
              picture: <Cat look={withVisibleCoat({ ...look, pattern: value })} />,
            }))}
            onChange={(pattern) => {
              wear({ pattern });
            }}
          />
          <Row
            name={text('creator.eyes')}
            value={look.leftEye}
            choices={APPEARANCE_OPTIONS.leftEye.map((value) => ({
              value,
              label: lookText('leftEye', value),
              picture: <Swatch background={art.eye(value)} />,
            }))}
            onChange={(eye) => {
              wear({ leftEye: eye, rightEye: eye });
            }}
          />
          <div className="actions">
            <button
              type="button"
              className="with-icon"
              onClick={() => {
                onChange({ appearance: rollAppearance(roll) });
              }}
            >
              <Icon name="dice" />
              {text('creator.rollCat')}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                onStep('fur');
              }}
            >
              {text('creator.more')}
            </button>
          </div>
        </div>
      </div>
      {guest && <p className="note">{text('storage.guestActive')}</p>}
    </Screen>
  );
}
