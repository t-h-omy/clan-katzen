import { useState } from 'react';
import { text } from '../../game/content/de.ts';
import type { Preferences } from '../ports.ts';
import { Settings } from '../start/Settings.tsx';
import { Hud } from './Hud.tsx';
import { Panel } from './Panel.tsx';
import { PauseMenu } from './PauseMenu.tsx';
import { placeOf } from './places.ts';
import type { Play } from './port.ts';
import { usePlayView, useVitals } from './use-play.ts';
import { WorldMap } from './WorldMap.tsx';

/** HUD above the canvas and at most one panel above the HUD. */
export function GameScreen({
  play,
  preferences,
  onChange,
  onLeave,
  onReload,
}: {
  play: Play;
  preferences: Preferences;
  onChange: (change: Partial<Preferences>) => void;
  onLeave: () => void;
  onReload: () => Promise<boolean>;
}) {
  const view = usePlayView(play);
  const vitals = useVitals(play);
  const [portraitSeen, setPortraitSeen] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [reloadFailed, setReloadFailed] = useState(false);
  const { panel, target } = view;

  if (vitals.dead) {
    return (
      <Panel
        title={text('death.title')}
        onClose={() => {}}
        footer={
          <button type="button" onClick={onLeave}>
            {text('common.mainMenu')}
          </button>
        }
      >
        <p>{text('death.text')}</p>
        <button
          type="button"
          className="primary"
          autoFocus
          disabled={reloading}
          onClick={() => {
            setReloading(true);
            setReloadFailed(false);
            void onReload().then((ok) => {
              setReloading(false);
              if (!ok) setReloadFailed(true);
            });
          }}
        >
          {text(reloading ? 'death.loading' : 'death.load')}
        </button>
        {reloadFailed && <p role="alert">{text('death.failed')}</p>}
      </Panel>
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
  const closePlace = () => {
    play.close('place');
  };
  const place = panel === 'place' && target ? placeOf(play.atlas, target) : undefined;
  return (
    <>
      <Hud play={play} view={view} bindings={preferences.bindings} minimap={preferences.minimap} />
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
      {panel === 'pause' && <PauseMenu play={play} view={view} onLeave={onLeave} />}
      {panel === 'map' && <WorldMap play={play} view={view} />}
      {place && (
        <Panel
          title={place.name}
          onClose={closePlace}
          footer={
            <button type="button" onClick={closePlace}>
              {text('panel.close')}
            </button>
          }
        >
          <p>{place.about}</p>
        </Panel>
      )}
      {view.away && (
        <Panel
          title={text('away.title')}
          onClose={play.resume}
          footer={
            <button type="button" className="primary" autoFocus onClick={play.resume}>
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
