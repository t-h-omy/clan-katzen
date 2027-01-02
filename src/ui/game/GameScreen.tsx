import { useCallback, useState } from 'react';
import { text } from '../../game/content/de.ts';
import type { Preferences } from '../ports.ts';
import { Settings } from '../start/Settings.tsx';
import { AidsPanel, CoachPanel } from './Aids.tsx';
import { BagPanel } from './Bag.tsx';
import { ReportPanel } from './DayReport.tsx';
import { DeathPanel } from './DeathPanel.tsx';
import { HelpPanel } from './Help.tsx';
import { Hud } from './Hud.tsx';
import { Panel } from './Panel.tsx';
import { PauseMenu } from './PauseMenu.tsx';
import { PlacePanel } from './PlacePanel.tsx';
import type { Play } from './port.ts';
import { QuestBook } from './QuestBook.tsx';
import { WakePanel } from './Rest.tsx';
import { DonePanel, TalkPanel } from './Talk.tsx';
import { usePlayView, useVitals } from './use-play.ts';
import { WorldMap } from './WorldMap.tsx';

/** HUD above the canvas and at most one panel above the HUD. */
export function GameScreen({
  play,
  preferences,
  onChange,
  onLeave,
  onSlots,
  onReload,
}: {
  play: Play;
  preferences: Preferences;
  onChange: (change: Partial<Preferences>) => void;
  onLeave: () => void;
  onSlots: () => Promise<void>;
  onReload: (revision: number) => Promise<boolean>;
}) {
  const view = usePlayView(play);
  const vitals = useVitals(play);
  const [portraitSeen, setPortraitSeen] = useState(false);
  const { panel, target, report, talk } = view;
  const { day } = vitals;
  const { bindings } = preferences;
  const foldTask = useCallback(
    (taskFolded: boolean) => {
      onChange({ taskFolded });
    },
    [onChange],
  );

  const hud = (
    <Hud
      play={play}
      view={view}
      bindings={bindings}
      minimap={preferences.minimap}
      isTaskFolded={preferences.taskFolded}
      onFoldTask={foldTask}
    >
      {/* Not in the first minute, which has something else to show. */}
      {view.touch && !portraitSeen && view.known.includes('clan') && (
        <div className="turn-hint notice">
          <p>{text('hud.portrait')}</p>
          <button
            type="button"
            onClick={() => {
              setPortraitSeen(true);
            }}
          >
            {text('hud.playAnyway')}
          </button>
        </div>
      )}
    </Hud>
  );

  // The HUD stays, so that everything fades out together.
  if (vitals.dead) {
    return (
      <>
        {hud}
        <DeathPanel play={play} onLeave={onLeave} onSlots={onSlots} onReload={onReload} />
      </>
    );
  }
  if (panel === 'settings') {
    return (
      <Settings
        preferences={preferences}
        onChange={onChange}
        onBack={() => {
          play.close('settings');
        }}
      />
    );
  }
  return (
    <>
      {hud}
      {panel === 'pause' && <PauseMenu play={play} view={view} onLeave={onLeave} />}
      {panel === 'report' && report && <ReportPanel play={play} report={report} />}
      {panel === 'map' && <WorldMap play={play} view={view} />}
      {panel === 'bag' && <BagPanel play={play} view={view} day={day} />}
      {panel === 'place' && target && <PlacePanel play={play} view={view} id={target} day={day} />}
      {panel === 'rest' && view.wake && <WakePanel play={play} view={view} wake={view.wake} />}
      {panel === 'quests' && <QuestBook play={play} view={view} bindings={bindings} />}
      {panel === 'aids' && <AidsPanel play={play} view={view} />}
      {panel === 'coach' && <CoachPanel play={play} view={view} />}
      {panel === 'help' && <HelpPanel play={play} view={view} bindings={bindings} />}
      {panel === 'talk' && talk?.kind === 'page' && (
        <TalkPanel play={play} view={view} talk={talk} name={vitals.name} bindings={bindings} />
      )}
      {panel === 'talk' && talk?.kind === 'end' && (
        <DonePanel play={play} view={view} talk={talk} onLeave={onLeave} />
      )}
      {view.away && (
        <Panel
          title={text('away.title')}
          onClose={play.resume}
          footer={
            <button type="button" className="primary" data-first-focus="" onClick={play.resume}>
              {text('away.resume')}
            </button>
          }
        >
          <p>{text('away.text')}</p>
        </Panel>
      )}
    </>
  );
}
