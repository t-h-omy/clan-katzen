import { useState } from 'react';
import { text } from '../../game/content/de.ts';
import { Confirm } from '../parts.tsx';
import type { Problem } from '../ports.ts';
import { Panel } from './Panel.tsx';
import type { Play, PlayView } from './port.ts';
import { useBrief } from './use-play.ts';

const SAVED_MS = 1000;

export function PauseMenu({
  play,
  view,
  onLeave,
}: {
  play: Play;
  view: PlayView;
  onLeave: () => void;
}) {
  const [leaving, setLeaving] = useState(false);
  const [exported, setExported] = useState<Problem | 'done'>();
  const { save, problem, canSave, report } = view;
  const saved = useBrief(save === 'saved' ? save : undefined, SAVED_MS);
  const isBusy = save === 'saving' || save === 'pending';
  const resume = () => {
    play.close('pause');
  };
  const exportNow = async () => {
    setExported(undefined);
    setExported((await play.exportNow()) ?? 'done');
  };

  let status = '';
  if (save === 'saving' || save === 'pending') status = text(`pause.${save}`);
  else if (saved) status = text('pause.saved');
  else if (exported === 'done') status = text('pause.exported');

  return (
    <>
      <Panel
        title={text('pause.title')}
        onClose={resume}
        footer={
          <button
            type="button"
            disabled={save === 'saving'}
            onClick={() => {
              if (play.hasUnsaved()) setLeaving(true);
              else onLeave();
            }}
          >
            {text('common.mainMenu')}
          </button>
        }
      >
        <div className="stack">
          <button type="button" className="primary" data-first-focus="" onClick={resume}>
            {text('pause.resume')}
          </button>
          <button
            type="button"
            disabled={!canSave}
            aria-describedby={canSave ? undefined : 'save-locked'}
            onClick={() => {
              // Stays enabled while saving, so it keeps the focus.
              if (!isBusy) void play.save();
            }}
          >
            {text(save === 'unsaved' ? 'common.retry' : 'pause.save')}
          </button>
          {!canSave && (
            <p id="save-locked" className="note">
              {text('pause.locked')}
            </p>
          )}
          {report && (
            <button
              type="button"
              onClick={() => {
                play.open('report');
              }}
            >
              {text('pause.report')}
            </button>
          )}
          <button type="button" onClick={() => void exportNow()}>
            {text(save === 'unsaved' ? 'pause.emergency' : 'pause.export')}
          </button>
          <button
            type="button"
            onClick={() => {
              play.open('settings');
            }}
          >
            {text('menu.settings')}
          </button>
        </div>
        <p role="status" className="message">
          {status}
        </p>
        <p role="alert" className="problem">
          {save === 'unsaved' &&
            problem &&
            `${text('pause.unsaved')} ${text(`problem.${problem}`)}`}
          {exported && exported !== 'done' && text(`problem.${exported}`)}
        </p>
      </Panel>
      {leaving && (
        <Confirm
          title={text('pause.leaveTitle')}
          confirm={text('pause.leave')}
          onConfirm={onLeave}
          onCancel={() => {
            setLeaving(false);
          }}
        >
          <p>{text('pause.leaveText')}</p>
        </Confirm>
      )}
    </>
  );
}
