import { useState } from 'react';
import { text } from '../../game/content/de.ts';
import { Confirm } from '../parts.tsx';
import type { Problem } from '../ports.ts';
import type { Play } from './port.ts';

/** Writes the running game into a file and tells how that went. */
export function useExport(play: Play) {
  const [exported, setExported] = useState<Problem | 'done'>();
  const exportNow = async () => {
    setExported(undefined);
    setExported((await play.exportNow()) ?? 'done');
  };
  return { exported, exportNow: () => void exportNow() };
}

/** Leads to the main menu, but never loses something without asking. */
export function useLeaving(play: Play, onLeave: () => void) {
  const [isAsking, setAsking] = useState(false);
  return {
    leave: () => {
      if (play.hasUnsaved()) setAsking(true);
      else onLeave();
    },
    question: isAsking && (
      <Confirm
        title={text('pause.leaveTitle')}
        confirm={text('pause.leave')}
        onConfirm={onLeave}
        onCancel={() => {
          setAsking(false);
        }}
      >
        <p>{text('pause.leaveText')}</p>
      </Confirm>
    ),
  };
}
