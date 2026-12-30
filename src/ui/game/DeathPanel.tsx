import type { MouseEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import { text } from '../../game/content/de.ts';
import { SETTLE_MS } from '../parts.tsx';
import { clockText, playedText } from '../time.ts';
import { Panel } from './Panel.tsx';
import { zoneName } from './places.ts';
import type { Checkpoint, Play } from './port.ts';

/** Where the way back leads and what it costs. */
export function CheckpointText({ checkpoint }: { checkpoint: Checkpoint | undefined }) {
  if (!checkpoint) return <p>{text('death.unusable')}</p>;
  const { day, minuteOfDay, zone, lostMs } = checkpoint;
  let lost = text('death.elsewhere');
  if (lostMs !== undefined) {
    lost =
      lostMs < 60_000 ? text('death.lostLittle') : text('death.lost', { time: playedText(lostMs) });
  }
  return (
    <>
      <p>{text('death.checkpoint', { day, time: clockText(minuteOfDay), zone: zoneName(zone) })}</p>
      <p>{lost}</p>
    </>
  );
}

/** GDD §7.2: the game stays frozen and is never saved. Escape leads nowhere. */
export function DeathPanel({
  play,
  onLeave,
  onSlots,
  onReload,
}: {
  play: Play;
  onLeave: () => void;
  /** Shows what is left when the last save cannot be loaded. */
  onSlots: () => Promise<void>;
  /** False if the slot no longer holds this save. */
  onReload: (revision: number) => Promise<boolean>;
}) {
  const [read, setRead] = useState<{ checkpoint: Checkpoint | undefined }>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const namedAt = useRef(-Infinity);
  useEffect(() => {
    let isOpen = true;
    play.checkpoint().then(
      (checkpoint) => {
        if (isOpen) setRead({ checkpoint });
      },
      () => {
        if (isOpen) setFailed(true);
      },
    );
    return () => {
      isOpen = false;
    };
  }, [play]);
  const isUnusable = read !== undefined && !read.checkpoint;
  /** Another tab may have saved meanwhile. Its save is named before it is loaded. */
  const loadNamed = async () => {
    if (read?.checkpoint && (await onReload(read.checkpoint.revision))) return;
    setRead({ checkpoint: await play.checkpoint() });
    namedAt.current = performance.now();
  };
  const goOn = async ({ timeStamp }: MouseEvent) => {
    // Not disabled meanwhile, because that would lose the focus. A quick second
    // press was not meant for a save that has just been named.
    if (busy || timeStamp - namedAt.current < SETTLE_MS) return;
    setBusy(true);
    setFailed(false);
    try {
      await (isUnusable ? onSlots() : loadNamed());
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };
  return (
    <Panel
      title={text('death.title')}
      tone="death"
      footer={
        <>
          <button
            type="button"
            className="primary"
            data-first-focus=""
            onClick={(event) => void goOn(event)}
          >
            {text(isUnusable ? 'death.slots' : busy ? 'death.loading' : 'death.load')}
          </button>
          <button type="button" onClick={onLeave}>
            {text('death.leave')}
          </button>
        </>
      }
    >
      <div role="status" className="stack">
        {read && <CheckpointText checkpoint={read.checkpoint} />}
      </div>
      <p role="alert" className="problem">
        {failed && text('death.failed')}
      </p>
    </Panel>
  );
}
