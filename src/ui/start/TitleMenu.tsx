import { useEffect, useRef } from 'react';
import { text } from '../../game/content/de.ts';
import type { SlotList } from '../ports.ts';
import { ReloadButton } from './Stumble.tsx';

export type MenuTarget = 'continue' | 'new' | 'slots' | 'settings' | 'credits';

export interface TitleMenuProps {
  slots: SlotList;
  storage: 'opening' | 'durable' | 'denied' | 'guest';
  stageFailed: boolean;
  introSeen: boolean;
  /** Entry that led away from the menu. It gets the focus back. */
  cameFrom: MenuTarget | undefined;
  onSelect: (target: MenuTarget) => void;
  onIntroSeen: () => void;
  onGuest: () => void;
  onRetry: () => void;
}

export function TitleMenu(props: TitleMenuProps) {
  const { slots, storage, cameFrom, onSelect } = props;
  const menu = useRef<HTMLElement>(null);
  const last = slots.kind === 'ready' ? slots.last : undefined;
  const usable = storage === 'durable' || storage === 'guest';
  const waiting = storage === 'opening' || (usable && slots.kind === 'loading');
  /** Nobody has played here yet. Then the way into the first game comes first. */
  const isFirst = usable && slots.kind === 'ready' && !last;

  const returned = useRef(false);
  useEffect(() => {
    if (returned.current || !cameFrom) return;
    const entry = menu.current?.querySelector<HTMLButtonElement>(`[data-entry="${cameFrom}"]`);
    if (!entry || entry.disabled) return;
    returned.current = true;
    entry.focus();
  });

  let reason = '';
  if (waiting) reason = text('menu.loading');
  else if (!usable) reason = text('menu.needsStorage');
  else if (slots.kind === 'ready' && !last) reason = text('menu.continueEmpty');
  else if (last && 'envelope' in last) {
    const { player, day } = last.envelope.payload;
    reason = text('menu.continueWith', { name: player.currentName, day });
  } else if (last) reason = text('menu.continueOlder');

  const entry = (target: MenuTarget, disabled = false, isMain = false) => (
    <button
      key={target}
      type="button"
      className={isMain ? 'primary' : undefined}
      data-entry={target}
      disabled={disabled}
      onClick={() => {
        onSelect(target);
      }}
    >
      {text(`menu.${target}`)}
    </button>
  );

  // Ready only once its place is certain, so that it never moves below a finger.
  const begin = entry('new', !usable || waiting, isFirst);
  const resume = (
    <button
      key="continue"
      type="button"
      className={isFirst ? undefined : 'primary'}
      data-entry="continue"
      disabled={!last}
      aria-describedby={reason ? 'continue-reason' : undefined}
      onClick={() => {
        onSelect('continue');
      }}
    >
      {text('menu.continue')}
    </button>
  );
  const why = (
    <p key="why" id="continue-reason">
      {reason}
    </p>
  );

  return (
    <main className="title">
      <header>
        <h1>{text('app.title')}</h1>
        <p>{text('app.tagline')}</p>
      </header>
      {props.stageFailed && (
        <section className="notice" role="alert">
          <p>{text('app.stageFailed')}</p>
          <ReloadButton />
        </section>
      )}
      {storage === 'denied' && (
        <section className="notice" aria-labelledby="denied">
          <h2 id="denied">{text('storage.deniedTitle')}</h2>
          <p>{text('storage.denied')}</p>
          <div className="actions">
            <button type="button" className="primary" onClick={props.onGuest}>
              {text('storage.guest')}
            </button>
            <button type="button" onClick={props.onRetry}>
              {text('common.retry')}
            </button>
          </div>
        </section>
      )}
      {usable && slots.kind === 'failed' && (
        <section className="notice" role="alert">
          <p>{text('storage.readFailed')}</p>
          <button type="button" onClick={props.onRetry}>
            {text('common.retry')}
          </button>
        </section>
      )}
      <nav ref={menu} className="menu" aria-label={text('common.mainMenu')}>
        {isFirst ? [begin, resume, why] : [resume, why, begin]}
        {entry('slots', !usable)}
        {entry('settings')}
        {entry('credits')}
      </nav>
      {storage === 'durable' && !props.introSeen && (
        <section className="notice calm" aria-labelledby="intro">
          {/* Nobody who wants to play has to read this first. */}
          <p>
            <strong id="intro">{text('storage.introTitle')}</strong> {text('storage.intro')}
          </p>
          <button type="button" onClick={props.onIntroSeen}>
            {text('common.understood')}
          </button>
        </section>
      )}
    </main>
  );
}
