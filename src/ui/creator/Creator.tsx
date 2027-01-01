import type { KeyboardEvent } from 'react';
import { useId, useRef, useState } from 'react';
import { text } from '../../game/content/de.ts';
import { CAST_NAMES, PREFIXES } from '../../game/content/names.ts';
import type { CreatorDraft, Roll } from '../../game/core/creator.ts';
import {
  DEFAULT_APPEARANCE,
  isCoatVisible,
  parseName,
  rollAppearance,
  rollPrefix,
} from '../../game/core/creator.ts';
import { DIFFICULTIES } from '../../game/core/state.ts';
import { Choices, Screen, Toggle } from '../parts.tsx';
import type { Problem, SlotCard } from '../ports.ts';
import { LookPanel } from './LookPanel.tsx';
import { NamePanel } from './NamePanel.tsx';
import { PreviewControls, PreviewStage, usePreviewView } from './Preview.tsx';

export const TABS = ['fur', 'face', 'body', 'name'] as const;
export const STEPS = [...TABS, 'difficulty', 'review'] as const;
export type Tab = (typeof TABS)[number];
export type Step = (typeof STEPS)[number];
const ASSISTS = ['huntAssist', 'combatAssist', 'aimAssist'] as const;

/** First step that still needs work. Later steps cannot be reached before. */
export function brokenStep(draft: CreatorDraft): 'fur' | 'name' | undefined {
  if (!isCoatVisible(draft.appearance)) return 'fur';
  return parseName(draft.name, CAST_NAMES).ok ? undefined : 'name';
}

export interface CreatorProps {
  step: Step;
  draft: CreatorDraft;
  target: SlotCard;
  roll: Roll;
  saving: boolean;
  problem: Problem | undefined;
  onChange: (change: Partial<CreatorDraft>) => void;
  /** Tabs lie next to each other, so they add no step to the history. */
  onTab: (tab: Tab) => void;
  onStep: (step: Step) => void;
  onBack: () => void;
  onCancel: () => void;
  onChooseSlot: () => void;
  onBegin: () => void;
}

export function Creator(props: CreatorProps) {
  if (props.step === 'difficulty') return <DifficultyStep {...props} />;
  if (props.step === 'review') return <ReviewStep {...props} />;
  return <CatStep {...props} step={props.step} />;
}

function Footer({
  onCancel,
  onBack,
  onNext,
  busy = false,
  next = text('common.next'),
}: {
  onCancel: () => void;
  onBack: () => void;
  onNext: () => void;
  busy?: boolean;
  next?: string;
}) {
  return (
    <>
      <button type="button" disabled={busy} onClick={onCancel}>
        {text('common.cancel')}
      </button>
      <button type="button" disabled={busy} onClick={onBack}>
        {text('common.back')}
      </button>
      <button type="button" className="primary" disabled={busy} onClick={onNext}>
        {next}
      </button>
    </>
  );
}

function CatStep({
  step,
  draft,
  roll,
  onChange,
  onTab,
  onStep,
  onBack,
  onCancel,
}: CreatorProps & { step: Tab }) {
  const id = useId();
  const [view, setView] = usePreviewView();
  const [attempts, setAttempts] = useState(0);
  const nameInput = useRef<HTMLInputElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const name = parseName(draft.name, CAST_NAMES);

  const next = () => {
    const broken = brokenStep(draft);
    if (broken === 'fur') onTab('fur');
    else if (step !== 'name') onStep('name');
    else if (broken) {
      setAttempts((count) => count + 1);
      nameInput.current?.focus();
    } else onStep('difficulty');
  };
  const moveTab = (event: KeyboardEvent) => {
    const now = TABS.indexOf(step);
    const last = TABS.length - 1;
    const target = {
      ArrowRight: now === last ? 0 : now + 1,
      ArrowLeft: now === 0 ? last : now - 1,
      Home: 0,
      End: last,
    }[event.key];
    const tab = target === undefined ? undefined : TABS[target];
    if (!tab) return;
    event.preventDefault();
    tabs.current?.querySelector<HTMLElement>(`[data-tab="${tab}"]`)?.focus();
    onTab(tab);
  };

  const title = text(step === 'name' ? 'creator.nameTitle' : 'creator.catTitle');
  return (
    <Screen
      className="creator"
      title={title}
      // Its own buttons for the name, or a double click would press the same one twice.
      footer={<Footer key={title} onCancel={onCancel} onBack={onBack} onNext={next} />}
    >
      <div className="creator-grid">
        <div className="creator-side">
          <PreviewStage look={draft.appearance} view={view} />
          <PreviewControls view={view} onChange={setView} />
        </div>
        <div className="creator-main">
          <div
            ref={tabs}
            className="tabs"
            role="tablist"
            aria-label={text('creator.tabs')}
            onKeyDown={moveTab}
          >
            {TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                id={`${id}${tab}`}
                data-tab={tab}
                aria-selected={tab === step}
                aria-controls={`${id}panel`}
                tabIndex={tab === step ? 0 : -1}
                onClick={() => {
                  onTab(tab);
                }}
              >
                {text(`creator.tab.${tab}`)}
              </button>
            ))}
          </div>
          <div id={`${id}panel`} role="tabpanel" aria-labelledby={`${id}${step}`}>
            {step === 'name' ? (
              <NamePanel
                draft={draft}
                result={name}
                attempts={attempts}
                input={nameInput}
                onChange={onChange}
                onRoll={() => {
                  onChange({ name: rollPrefix(PREFIXES, draft.name, CAST_NAMES, roll) });
                }}
              />
            ) : (
              <>
                <div className="actions">
                  <button
                    type="button"
                    onClick={() => {
                      onChange({ appearance: rollAppearance(roll) });
                    }}
                  >
                    {text('creator.rollCat')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onChange({ appearance: { ...DEFAULT_APPEARANCE } });
                    }}
                  >
                    {text('creator.resetCat')}
                  </button>
                </div>
                <LookPanel
                  tab={step}
                  look={draft.appearance}
                  onChange={(change) => {
                    onChange({ appearance: { ...draft.appearance, ...change } });
                  }}
                />
              </>
            )}
          </div>
        </div>
      </div>
    </Screen>
  );
}

function DifficultyStep({ draft, onChange, onStep, onBack, onCancel }: CreatorProps) {
  const { settings } = draft;
  return (
    <Screen
      title={text('creator.difficultyTitle')}
      footer={
        <Footer
          onCancel={onCancel}
          onBack={onBack}
          onNext={() => {
            onStep('review');
          }}
        />
      }
    >
      <Choices
        kind="card"
        legend={text('creator.difficultyTitle')}
        note={text('difficulty.note')}
        choices={DIFFICULTIES.map((value) => ({
          value,
          label: text(`difficulty.${value}`),
          hint: text(`difficulty.${value}.text`),
        }))}
        value={settings.difficulty}
        onChange={(difficulty) => {
          onChange({ settings: { ...settings, difficulty } });
        }}
      />
      <fieldset className="choices">
        <legend>{text('assist.title')}</legend>
        <div className="options card">
          {ASSISTS.map((assist) => (
            <Toggle
              key={assist}
              label={text(`assist.${assist}`)}
              hint={text(`assist.${assist}.text`)}
              checked={settings[assist]}
              onChange={(on) => {
                onChange({ settings: { ...settings, [assist]: on } });
              }}
            />
          ))}
        </div>
      </fieldset>
    </Screen>
  );
}

function ReviewStep(props: CreatorProps) {
  const { draft, target, saving, problem, onBack, onCancel, onBegin, onChooseSlot } = props;
  const [view] = usePreviewView();
  const name = parseName(draft.name, CAST_NAMES);
  const assists = ASSISTS.filter((assist) => draft.settings[assist]);
  const rows = [
    [text('creator.address'), text(`address.${draft.address}`)],
    [text('creator.difficultyTitle'), text(`difficulty.${draft.settings.difficulty}`)],
    [
      text('assist.title'),
      assists.map((assist) => text(`assist.${assist}`)).join(', ') || text('assist.none'),
    ],
  ];
  return (
    <Screen
      title={text('creator.reviewTitle')}
      footer={
        <Footer
          onCancel={onCancel}
          onBack={onBack}
          onNext={onBegin}
          busy={saving}
          next={text(saving ? 'creator.saving' : problem ? 'common.retry' : 'creator.begin')}
        />
      }
    >
      {problem && (
        <div className="notice" role="alert">
          <p>{text('creator.saveFailed')}</p>
          <p>{text(`problem.${problem}`)}</p>
          {(problem === 'conflict' || problem === 'occupied') && (
            <button type="button" onClick={onChooseSlot}>
              {text('creator.chooseSlot')}
            </button>
          )}
        </div>
      )}
      <div className="review">
        <PreviewStage look={draft.appearance} view={view} />
        <div>
          <h2>{name.ok ? name.fullName : text('creator.noName')}</h2>
          <dl>
            <div>
              <dt>{text('slots.name', { slot: target.slotId })}</dt>
              <dd>
                {target.status === 'empty'
                  ? text('slots.empty')
                  : text('creator.replaces', { slot: target.slotId })}
              </dd>
            </div>
            {rows.map(([term, value]) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </Screen>
  );
}
