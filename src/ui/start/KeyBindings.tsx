import { useState } from 'react';
import { text } from '../../game/content/de.ts';
import type { Action, Bindings, Key } from '../bindings.ts';
import { actionOf, ACTIONS, bind, DEFAULT_BINDINGS, isBindable, keyFrom } from '../bindings.ts';
import { Confirm } from '../parts.tsx';

export function KeyBindings({
  bindings,
  onChange,
}: {
  bindings: Bindings;
  onChange: (bindings: Bindings) => void;
}) {
  const [waiting, setWaiting] = useState<Action>();
  const [message, setMessage] = useState('');
  const [conflict, setConflict] = useState<{ action: Action; key: Key; owner: Action }>();

  const take = (action: Action, key: Key) => {
    if (!isBindable(key.code)) {
      setMessage(text('settings.reserved'));
      return;
    }
    setWaiting(undefined);
    setMessage('');
    const owner = actionOf(bindings, key.code);
    if (owner && owner !== action) setConflict({ action, key, owner });
    else onChange(bind(bindings, action, key));
  };

  return (
    <section className="keys">
      <h3>{text('settings.keys')}</h3>
      <p className="note">{text('settings.keys.text')}</p>
      <div className="key-list">
        {ACTIONS.map((action) => {
          const name = text(`action.${action}`);
          const isWaiting = waiting === action;
          const key = isWaiting ? text('settings.press') : bindings[action].label;
          return (
            <button
              key={action}
              type="button"
              aria-label={text('settings.keyOf', { action: name, key })}
              aria-pressed={isWaiting}
              onClick={() => {
                setWaiting(action);
                setMessage('');
              }}
              onBlur={() => {
                if (isWaiting) setWaiting(undefined);
              }}
              onKeyDown={(event) => {
                if (!isWaiting) return;
                event.preventDefault();
                event.stopPropagation();
                if (event.repeat) return;
                if (event.code === 'Escape') setWaiting(undefined);
                else take(action, keyFrom(event));
              }}
            >
              <span>{name}</span>
              <kbd>{key}</kbd>
            </button>
          );
        })}
      </div>
      <p role="status" className="problem">
        {message}
      </p>
      <button
        type="button"
        onClick={() => {
          onChange(DEFAULT_BINDINGS);
        }}
      >
        {text('settings.defaults')}
      </button>
      {conflict && (
        <Confirm
          title={text('settings.taken')}
          confirm={text('settings.swap')}
          onConfirm={() => {
            onChange(bind(bindings, conflict.action, conflict.key));
            setConflict(undefined);
          }}
          onCancel={() => {
            setConflict(undefined);
          }}
        >
          <p>
            {text('settings.takenText', {
              key: conflict.key.label,
              owner: text(`action.${conflict.owner}`),
              old: bindings[conflict.action].label,
            })}
          </p>
        </Confirm>
      )}
    </section>
  );
}
