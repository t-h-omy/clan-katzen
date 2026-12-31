import type { ReactNode } from 'react';
import { useLayoutEffect, useRef } from 'react';
import { text } from '../../game/content/de.ts';
import { HEALER_DEN, PILE } from '../../game/core/content.ts';
import { aimOf } from '../aim.ts';
import type { Bindings } from '../bindings.ts';
import { Portrait } from '../cat.tsx';
import { clockText } from '../time.ts';
import { Icon } from './icons.tsx';
import { Minimap } from './Minimap.tsx';
import { goalName, placeOf, zoneName } from './places.ts';
import type { News, Note, Play, PlayView } from './port.ts';
import { isHerb, portionText, thingName } from './things.tsx';
import { TouchControls } from './TouchControls.tsx';
import { useBrief, useTurn, useVitals } from './use-play.ts';

const BRIEF_MS = 1500;
/** A whole sentence takes longer to read, and news may hold several. */
const NOTE_MS = 3000;
const NEWS_MS = 5000;
const VITALS = [
  ['hp', 'heart'],
  ['stamina', 'bolt'],
  ['hunger', 'prey'],
  ['energy', 'moon'],
] as const;

function noteText(note: Note, herbSlots: number): string {
  switch (note.kind) {
    case 'prey': {
      const portions = portionText(note.portions);
      return text('note.prey', { thing: thingName(note.prey), portions });
    }
    case 'herb':
      return text('note.herb', { thing: thingName(note.herb) });
    case 'refused':
      return text(`note.${note.reason}`, { max: herbSlots });
  }
}
const newsText = (news: News): string =>
  text(`news.${news.kind}`, {
    ...('day' in news && { day: news.day }),
    ...('portions' in news && { portions: portionText(news.portions) }),
  });

/** What the button of the current target does. */
function promptText(atlas: Play['atlas'], { target, thing, prey, herbs }: PlayView): string {
  if (thing) return text(isHerb(thing) ? 'hud.gather' : 'hud.take', { thing: thingName(thing) });
  if (target === PILE && prey.length > 0) return text('hud.deliver');
  if (target === HEALER_DEN && herbs.length > 0) return text('hud.deliverHerbs');
  return target ? text('hud.look', { place: placeOf(atlas, target).name }) : '';
}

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
  const arrived = useBrief(view.zone, BRIEF_MS, { showFirst: true });
  const found = useBrief(view.found, BRIEF_MS);
  const note = useBrief(view.note, NOTE_MS);
  // Nobody asked for it, so nobody would miss what a panel has covered.
  const news = useBrief(view.news, NEWS_MS, { hold: view.panel !== undefined || view.away });
  const saved = useBrief(view.save === 'saved' ? view.save : undefined, 1000);
  const { warning } = view;
  // In the same order as below.
  const turn = useTurn(warning ?? view.blocked ?? found ?? note ?? news ?? arrived);
  const { atlas } = play;
  const { goal, target, via } = view;
  // Some buttons go away with what they did and take the focus along. Before a panel opens,
  // so that the panel gives the focus back to the game.
  useLayoutEffect(() => {
    if (document.activeElement === document.body) root.current?.focus();
  });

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
  else if (note) banner = noteText(note, play.limits.herbs);
  else if (news) banner = news.map(newsText).join(' ');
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
          <span>{text('hud.bag', { count: view.prey.length, max: play.limits.prey })}</span>
          <span>
            {text('hud.pile', { count: view.pile, state: text(`pile.${view.pileState}`) })}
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
            aria-label={text('hud.openBag')}
            onClick={() => {
              play.open('bag');
            }}
          >
            <Icon name="bag" />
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
          {banner && <span key={turn}>{banner}</span>}
        </p>
      </div>
      {children}

      <div className="hud-bottom">
        {target && (
          <button
            type="button"
            className="prompt"
            data-aim={target}
            onClick={(event) => {
              play.use(aimOf(event) ?? target);
            }}
          >
            {!view.touch && <kbd>{bindings.interact.label}</kbd>}
            {promptText(atlas, view)}
          </button>
        )}
        {view.touch && !view.panel && !view.away && <TouchControls play={play} view={view} />}
      </div>
    </main>
  );
}
