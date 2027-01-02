import { useId } from 'react';
import { text } from '../../game/content/de.ts';
import { PREFIXES } from '../../game/content/names.ts';
import type { CreatorDraft } from '../../game/core/creator.ts';
import { ADDRESSES } from '../../game/core/state.ts';
import { Choices } from '../parts.tsx';
import type { NameFieldProps } from './NameField.tsx';
import { NameField } from './NameField.tsx';

export function NamePanel({
  draft,
  onChange,
  ...field
}: Omit<NameFieldProps, 'name' | 'onChange'> & {
  draft: CreatorDraft;
  onChange: (change: Partial<CreatorDraft>) => void;
}) {
  const id = useId();
  const { result } = field;
  return (
    <>
      <NameField
        {...field}
        label={text('creator.name')}
        name={draft.name}
        onChange={(name) => {
          onChange({ name });
        }}
      >
        <p className="note">{text('creator.nameHelp')}</p>
        <p className="full-name" aria-live="polite">
          {result.ok ? text('creator.fullName', { name: result.fullName }) : text('creator.noName')}
        </p>
      </NameField>
      <Choices
        legend={text('creator.address')}
        choices={ADDRESSES.map((value) => ({ value, label: text(`address.${value}`) }))}
        value={draft.address}
        onChange={(address) => {
          onChange({ address });
        }}
      />
      <section aria-labelledby={`${id}suggestions`}>
        <h2 id={`${id}suggestions`}>{text('creator.suggestions')}</h2>
        <div className="actions suggestions">
          {PREFIXES.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={result.ok && result.prefix === name}
              onClick={() => {
                onChange({ name });
              }}
            >
              {name}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
