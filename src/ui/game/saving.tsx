import { useState } from 'react';
import { text } from '../../game/content/de.ts';
import { Confirm } from '../parts.tsx';
import type { Problem } from '../ports.ts';
import type { Play, PlayView } from './port.ts';

/** Writes the running game into a file and tells how that went. */
export function useExport(play: Play) {
  const [exported, setExported] = useState<Problem | 'done'>();
  const exportNow = async () => {
    setExported(undefined);
    setExported((await play.exportNow()) ?? 'done');
  };
  return { exported, exportNow: () => void exportNow() };
}

/** Why a running game could not be saved. Nobody can choose its place again. */
export const reasonOf = (problem: Problem): string =>
  text(problem === 'conflict' ? 'problem.overtaken' : `problem.${problem}`);
/** Once another tab has written into the same place, every further try fails as well. */
export const canRetry = ({ save, problem }: Pick<PlayView, 'save' | 'problem'>): boolean =>
  save !== 'unsaved' || problem !== 'conflict';

/** What has gone wrong with the save and with the file, and each reason only once. */
export function troubleOf(save: Problem | undefined, exported: Problem | 'done' | undefined) {
  const words: string[] = [];
  if (save) words.push(text('pause.unsaved'), reasonOf(save));
  if (exported && exported !== 'done') {
    words.push(text('pause.exportFailed'));
    if (exported !== save) words.push(text(`problem.${exported}`));
  }
  return words.join(' ');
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
