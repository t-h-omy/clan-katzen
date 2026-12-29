import { text } from '../../game/content/de.ts';
import { COAT_PAIRS, isCoatVisible } from '../../game/core/creator.ts';
import type { Appearance } from '../../game/core/state.ts';
import { APPEARANCE_OPTIONS } from '../../game/core/state.ts';
import { Cat, Portrait, useCatArt } from '../cat.tsx';
import { Choices } from '../parts.tsx';
import { lookText } from './look.ts';

export type LookTab = 'fur' | 'face' | 'body';
interface PanelProps {
  look: Appearance;
  onChange: (change: Partial<Appearance>) => void;
}

type ShapeField = 'pattern' | 'furLength' | 'whiteMarkings' | 'body' | 'tail' | 'ears';

function Shape({ field, look, onChange }: PanelProps & { field: ShapeField }) {
  const options: readonly Appearance[ShapeField][] = APPEARANCE_OPTIONS[field];
  return (
    <Choices
      kind="tile"
      legend={text(`look.${field}`)}
      choices={options.map((value) => {
        const changed = { ...look, [field]: value };
        return {
          value,
          label: lookText(field, value),
          picture:
            field === 'ears' ? (
              <Portrait look={changed} />
            ) : (
              <Cat look={changed} direction={field === 'whiteMarkings' ? 'south' : 'east'} />
            ),
        };
      })}
      value={look[field]}
      onChange={(value) => {
        onChange({ [field]: value });
      }}
    />
  );
}

const Swatch = ({ background }: { background: string }) => (
  <span className="swatch-color" style={{ background }} />
);

function FurPanel({ look, onChange }: PanelProps) {
  const art = useCatArt();
  const legal = COAT_PAIRS[look.baseColor];
  const solid = look.pattern === 'solid';
  const visible = isCoatVisible(look);
  return (
    <>
      <Choices
        kind="swatch"
        legend={text('look.baseColor')}
        choices={APPEARANCE_OPTIONS.baseColor.map((value) => ({
          value,
          label: lookText('baseColor', value),
          picture: <Swatch background={art.fur(value)} />,
        }))}
        value={look.baseColor}
        onChange={(baseColor) => {
          onChange({ baseColor });
        }}
      />
      <Shape field="pattern" look={look} onChange={onChange} />
      <Choices
        kind="swatch"
        legend={text('look.patternColor')}
        note={text(solid ? 'creator.solidHint' : 'creator.contrastHint')}
        disabled={solid}
        choices={APPEARANCE_OPTIONS.patternColor.map((value) => ({
          value,
          label: lookText('patternColor', value),
          picture: <Swatch background={art.fur(value)} />,
          // The current one stays reachable, the notice below explains it.
          disabled: !legal.includes(value) && value !== look.patternColor,
        }))}
        value={look.patternColor}
        onChange={(patternColor) => {
          onChange({ patternColor });
        }}
      />
      {!visible && (
        <div className="notice" role="alert">
          <p>
            {text('creator.contrastProblem', {
              color: lookText('patternColor', look.patternColor),
            })}
          </p>
          <div className="actions">
            {legal.map((patternColor) => (
              <button
                key={patternColor}
                type="button"
                onClick={() => {
                  onChange({ patternColor });
                }}
              >
                {lookText('patternColor', patternColor)}
              </button>
            ))}
          </div>
        </div>
      )}
      <Shape field="furLength" look={look} onChange={onChange} />
      <Shape field="whiteMarkings" look={look} onChange={onChange} />
    </>
  );
}

function FacePanel({ look, onChange }: PanelProps) {
  const art = useCatArt();
  return (
    <>
      {(['leftEye', 'rightEye'] as const).map((field) => (
        <Choices
          key={field}
          kind="swatch"
          legend={text(`look.${field}`)}
          choices={APPEARANCE_OPTIONS[field].map((value) => ({
            value,
            label: lookText(field, value),
            picture: <Swatch background={art.eye(value)} />,
          }))}
          value={look[field]}
          onChange={(value) => {
            onChange({ [field]: value });
          }}
        />
      ))}
      <Shape field="ears" look={look} onChange={onChange} />
    </>
  );
}

export function LookPanel({ tab, ...props }: PanelProps & { tab: LookTab }) {
  if (tab === 'fur') return <FurPanel {...props} />;
  if (tab === 'face') return <FacePanel {...props} />;
  return (
    <>
      <Shape field="body" {...props} />
      <Shape field="tail" {...props} />
    </>
  );
}
