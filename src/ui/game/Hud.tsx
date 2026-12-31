import type { ReactNode } from 'react';
import { useLayoutEffect, useRef } from 'react';
import { text } from '../../game/content/de.ts';
import type { Bindings } from '../bindings.ts';
import { Portrait } from '../cat.tsx';
import { clockText } from '../time.ts';
import { Icon } from './icons.tsx';
import { Minimap } from './Minimap.tsx';
import { goalName, placeOf, zoneName } from './places.ts';
import type { Play, PlayView } from './port.ts';
import { TouchControls } from './TouchControls.tsx';
import { useBrief, useVitals } from './use-play.ts';

const BRIEF_MS = 1500;
/** A whole sentence takes longer to read. */
const REFUSAL_MS = 3000;
const BAG_PIECES = 4;
const VITALS = [
  ['hp', 'heart'],
  ['stamina', 'bolt'],
  ['hunger', 'prey'],
  ['energy', 'moon'],
] as const;

export const pileState = (portions: number) =>
  portions <= 6 ? 'critical' : portions <= 15 ? 'scarce' : portions <= 23 ? 'enough' : 'good';

export function Hud({
  play,
  view,
  bindings,
  minimap,
  children,
}: {
  play: Play;
  view: PlayView;
  bindings: Bindings;
  minimap: boolean;
  /** Lies right above the controls. */
  children?: ReactNode;
}) {
  const root = useRef<HTMLElement>(null);
  const vitals = useVitals(play);
  const arrived = useBrief(view.zone, BRIEF_MS, true);
  const found = useBrief(view.found, BRIEF_MS);
  const unknown = useBrief(view.unknownPresses, REFUSAL_MS);
  const saved = useBrief(view.save === 'saved' ? view.save : undefined, 1000);
  const warning = view.warning;
  const { atlas } = play;
  const { goal, target, via } = view;
  // Before a panel opens, so that the panel gives the focus back to the game.
  useLayoutEffect(() => {
    root.current?.focus();
  }, []);

  let banner = '';
  if (warning) {
    banner = warning
      .map(({ stat, threshold }) =>
        text(stat === 'hunger' ? 'hud.hungerWarning' : 'hud.energyWarning', { value: threshold }),
      )
      .join(' ');
  } else if (view.blocked) banner = text('hud.blocked', { zone: zoneName(view.blocked) });
  // A discovery is told only once, so the answer to a press waits for it.
  else if (found) banner = text('hud.found', { place: placeOf(atlas, found).name });
  else if (unknown) banner = text('hud.unknownPlace');
  else if (arrived) banner = zoneName(arrived);

  const goalText =
    goal &&
    (via
      ? text('hud.goalVia', { place: goalName(atlas, goal), zone: zoneName(via) })
      : text('hud.goal', { place: goalName(atlas, goal), tiles: view.distance }));

  return (
    <main className="hud" ref={root} tabIndex={-1} aria-label={vitals.name}>
      <section className="hud-status" aria-label={text('hud.status')}>
        <div className="hud-name">
          <Portrait look={play.look} />
          <h1>{vitals.name}</h1>
        </div>
        <div className="vitals">
          {VITALS.map(([vital, icon]) => {
            const value = vitals[vital];
            const max = vital === 'stamina' ? view.maxStamina : 100;
            const low = (vital === 'hunger' && value <= 30) || (vital === 'energy' && value <= 20);
            return (
              <div
                key={vital}
                className={`vital ${vital}`}
                role="meter"
                aria-label={text(`hud.${vital}`)}
                aria-valuemin={0}
                aria-valuemax={max}
                aria-valuenow={value}
                aria-valuetext={`${text('hud.value', { value, max })}${low ? ` · ${text('hud.low')}` : ''}`}
              >
                <Icon name={icon} />
                <span className="long">{text(`hud.${vital}`)}</span>
                <span className="short">{text(`hud.${vital}.short`)}</span>
                <span className="value">
                  {value}
                  {low && <span aria-hidden="true"> !</span>}
                </span>
                <span className="bar">
                  <span style={{ width: `${String((value / max) * 100)}%` }} />
                </span>
              </div>
            );
          })}
        </div>
        <p className="supply">
          <span>{text('hud.bag', { count: view.bag, max: BAG_PIECES })}</span>
          <span>
            {text('hud.pile', { count: view.pile, state: text(`pile.${pileState(view.pile)}`) })}
          </span>
        </p>
      </section>

      <section className="hud-side">
        <p className="hud-time">
          <span>{text('hud.day', { day: vitals.day })}</span>
          <span className="season">{text(`season.${vitals.season}`)}</span>
          <span>{clockText(vitals.minuteOfDay)}</span>
          <span className="weather">
            <Icon name={vitals.weather} />
            <span className="weather-word">{text(`weather.${vitals.weather}`)}</span>
          </span>
        </p>
        <div className="hud-buttons">
          <button
            type="button"
            className={minimap ? 'to-map with-minimap' : 'to-map'}
            aria-label={text('hud.map')}
            onClick={() => {
              play.open('map');
            }}
          >
            {minimap && <Minimap atlas={atlas} view={view} />}
            <Icon name="map" />
          </button>
          <button
            type="button"
            aria-label={text('hud.pause')}
            onClick={() => {
              play.open('pause');
            }}
          >
            <Icon name="pause" />
          </button>
        </div>
      </section>

      <div className="hud-messages">
        <p role="status" className="banner">
          {(view.save === 'pending' ||
            view.save === 'saving' ||
            view.save === 'unsaved' ||
            saved) && <Icon name="save" />}
          {view.save === 'pending' || view.save === 'saving' || view.save === 'unsaved'
            ? text(`pause.${view.save}`)
            : saved
              ? text('pause.saved')
              : ''}
        </p>
        {goal && (
          <button
            type="button"
            className="goal"
            aria-label={`${goalText ?? ''}, ${text(`direction.${view.bearing as 0}`)}. ${text('hud.goalEnd')}`}
            onClick={() => {
              play.setGoal(undefined);
            }}
          >
            <Icon name="arrow" turn={view.bearing} />
            <span>{goalText}</span>
            <span aria-hidden="true">✕</span>
          </button>
        )}
        <p role="status" className="banner">
          {banner}
        </p>
      </div>
      {children}

      <div className="hud-bottom">
        {target && (
          <button
            type="button"
            className="prompt"
            onClick={() => {
              play.press('prompt', 'interact');
              play.release('prompt');
            }}
          >
            {!view.touch && <kbd>{bindings.interact.label}</kbd>}
            {text('hud.look', { place: placeOf(atlas, target).name })}
          </button>
        )}
        {view.touch && !view.panel && !view.away && <TouchControls play={play} view={view} />}
      </div>
    </main>
  );
}
