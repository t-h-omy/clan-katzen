import type { TextKey } from '../../game/content/de.ts';
import { text } from '../../game/content/de.ts';
import { SilentNote } from '../parts.tsx';
import { Panel } from './Panel.tsx';
import type { Panel as PanelId, Play, PlayView } from './port.ts';
import { useExport, useLeaving } from './saving.tsx';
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
  const { leave, question } = useLeaving(play, onLeave);
  const { exported, exportNow } = useExport(play);
  const { save, problem, canSave, report, closed } = view;
  const saved = useBrief(save === 'saved' ? save : undefined, SAVED_MS);
  const isBusy = save === 'saving' || save === 'pending';
  const resume = () => {
    play.close('pause');
  };

  /** Leads to another panel. On the way back it has the focus again. */
  const entry = (panel: PanelId, label: TextKey) => (
    <button
      type="button"
      data-first-focus={closed === panel ? '' : undefined}
      onClick={() => {
        play.open(panel);
      }}
    >
      {text(label)}
    </button>
  );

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
          <button type="button" disabled={save === 'saving'} onClick={leave}>
            {text('common.mainMenu')}
          </button>
        }
      >
        <SilentNote />
        <div className="stack choices">
          <button
            type="button"
            className="primary"
            data-first-focus={closed ? undefined : ''}
            onClick={resume}
          >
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
              {text(view.isBusy ? 'pause.busy' : 'pause.locked')}
            </p>
          )}
          {entry('quests', 'quests.title')}
          {report && entry('report', 'pause.report')}
          <button type="button" onClick={exportNow}>
            {text(save === 'unsaved' ? 'pause.emergency' : 'pause.export')}
          </button>
          {entry('aids', 'aids.title')}
          {entry('help', 'help.title')}
          {entry('settings', 'menu.settings')}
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
      {question}
    </>
  );
}
