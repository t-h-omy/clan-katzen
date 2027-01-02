import type { ReactNode, RefObject } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import { text } from '../../game/content/de.ts';
import type { NameResult } from '../../game/core/creator.ts';
import { APPRENTICE_SUFFIX } from '../../game/core/creator.ts';
import { Icon } from '../game/icons.tsx';

export interface NameFieldProps {
  name: string;
  result: NameResult;
  /** How often the player tried to go on without a name. Then even an empty one gets its error. */
  attempts: number;
  input: RefObject<HTMLInputElement | null>;
  onChange: (name: string) => void;
  onRoll: () => void;
}

/** One line for the first half of the name, with a dice and the reason why it is refused. */
export function NameField({
  name,
  result,
  attempts,
  input,
  onChange,
  onRoll,
  label,
  onEnter,
  children,
}: NameFieldProps & {
  label: string;
  /** With it the second half stands right behind the line. */
  onEnter?: () => void;
  /** What stands below. */
  children: ReactNode;
}) {
  const id = useId();
  const [left, setLeft] = useState(false);
  // One letter is no mistake yet while the player still types.
  const typing = attempts === 0 && (name === '' || (!left && name.trim().length < 2));
  const problem = result.ok || typing ? undefined : result.problem;
  const reason = useRef<HTMLParagraphElement>(null);
  // On a phone the reason would otherwise stay below the edge of the screen.
  useEffect(() => {
    if (attempts > 0) reason.current?.scrollIntoView({ block: 'nearest' });
  }, [attempts]);
  const line = (
    <input
      ref={input}
      id={`${id}name`}
      type="text"
      value={name}
      autoComplete="off"
      autoCapitalize="words"
      enterKeyHint="done"
      spellCheck={false}
      aria-invalid={problem !== undefined}
      aria-describedby={`${id}problem ${id}below`}
      onBlur={() => {
        setLeft(true);
        // The second half may have been typed as well, and it is there already.
        if (onEnter && result.ok) onChange(result.prefix);
      }}
      onChange={(event) => {
        setLeft(false);
        onChange(event.target.value);
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Enter') return;
        // Otherwise the same press would push the button that gets the focus.
        event.preventDefault();
        if (onEnter) onEnter();
        // This puts the keyboard of a phone away.
        else event.currentTarget.blur();
      }}
    />
  );
  return (
    <div className="field">
      <label htmlFor={`${id}name`}>{label}</label>
      <div className="field-row">
        {onEnter ? (
          <span className="name-box">
            {line}
            <span aria-hidden="true">{APPRENTICE_SUFFIX}</span>
          </span>
        ) : (
          line
        )}
        {onEnter ? (
          <button
            type="button"
            className="icon-only"
            aria-label={text('creator.rollName')}
            title={text('creator.rollName')}
            onClick={onRoll}
          >
            <Icon name="dice" />
          </button>
        ) : (
          <button type="button" onClick={onRoll}>
            {text('creator.rollName')}
          </button>
        )}
      </div>
      <p ref={reason} id={`${id}problem`} className="problem" role="status">
        {problem && text(`name.${problem}`)}
      </p>
      <div id={`${id}below`} className="field-below">
        {children}
      </div>
    </div>
  );
}
