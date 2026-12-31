import { useState } from 'react';
import { text } from '../../game/content/de.ts';
import type { Preferences } from '../ports.ts';
import { Settings } from '../start/Settings.tsx';
import { DeathPanel } from './DeathPanel.tsx';
import { Hud } from './Hud.tsx';
import { Panel } from './Panel.tsx';
import { PauseMenu } from './PauseMenu.tsx';
import { PlacePanel } from './PlacePanel.tsx';
import type { Play } from './port.ts';
import { WakePanel } from './Rest.tsx';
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
  const { panel, target } = view;

  const hud = (
    <Hud play={play} view={view} bindings={preferences.bindings} minimap={preferences.minimap}>
      {view.touch && !portraitSeen && (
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
      {panel === 'map' && <WorldMap play={play} view={view} />}
      {panel === 'place' && target && <PlacePanel play={play} id={target} />}
      {panel === 'rest' && view.wake && <WakePanel play={play} view={view} wake={view.wake} />}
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
