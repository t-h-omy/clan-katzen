import type { RefObject } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import { text } from '../../game/content/de.ts';
import { PREFIXES } from '../../game/content/names.ts';
import type { CreatorDraft, NameResult } from '../../game/core/creator.ts';
import { ADDRESSES } from '../../game/core/state.ts';
import { Choices } from '../parts.tsx';

export function NamePanel({
  draft,
  result,
  attempts,
  input,
  onChange,
  onRoll,
}: {
  draft: CreatorDraft;
  result: NameResult;
  /** How often the player tried to go on without a name. Then even an empty one gets its error. */
  attempts: number;
  input: RefObject<HTMLInputElement | null>;
  onChange: (change: Partial<CreatorDraft>) => void;
  onRoll: () => void;
}) {
  const id = useId();
  const [left, setLeft] = useState(false);
  // One letter is no mistake yet while the player still types.
  const typing = attempts === 0 && (draft.name === '' || (!left && draft.name.trim().length < 2));
  const problem = result.ok || typing ? undefined : result.problem;
  const reason = useRef<HTMLParagraphElement>(null);
  // On a phone the reason would otherwise stay below the edge of the screen.
  useEffect(() => {
    if (attempts > 0) reason.current?.scrollIntoView({ block: 'nearest' });
  }, [attempts]);
  return (
    <>
      <div className="field">
        <label htmlFor={`${id}name`}>{text('creator.name')}</label>
        <div className="field-row">
          <input
            ref={input}
            id={`${id}name`}
            type="text"
            value={draft.name}
            autoComplete="off"
            autoCapitalize="words"
            spellCheck={false}
            aria-invalid={problem !== undefined}
            aria-describedby={`${id}problem ${id}help`}
            onBlur={() => {
              setLeft(true);
            }}
            onChange={(event) => {
              setLeft(false);
              onChange({ name: event.target.value });
            }}
          />
          <button type="button" onClick={onRoll}>
            {text('creator.rollName')}
          </button>
        </div>
        <p ref={reason} id={`${id}problem`} className="problem" role="status">
          {problem && text(`name.${problem}`)}
        </p>
        <p id={`${id}help`} className="note">
          {text('creator.nameHelp')}
        </p>
        <p className="full-name" aria-live="polite">
          {result.ok ? text('creator.fullName', { name: result.fullName }) : text('creator.noName')}
        </p>
      </div>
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
