import type { ReactNode } from 'react';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import type { TextKey } from '../../game/content/de.ts';
import { text } from '../../game/content/de.ts';
import { isNight } from '../../game/core/clock.ts';
import { HEALER_DEN, PILE } from '../../game/core/content.ts';
import type { Id } from '../../game/core/ids.ts';
import { aimOf } from '../aim.ts';
import type { Bindings } from '../bindings.ts';
import { Portrait } from '../cat.tsx';
import { clockText } from '../time.ts';
import { catOf, isCat } from './cats.ts';
import { coversOf, LASTING } from './covers.ts';
import { Icon } from './icons.tsx';
import { Minimap } from './Minimap.tsx';
import { leadName, leadOf, placeOf, zoneName } from './places.ts';
import type { News, Note, Play, PlayView } from './port.ts';
import { TaskBanner } from './TaskBanner.tsx';
import { titleOf } from './tasks.ts';
import { isHerb, portionText, thingName } from './things.tsx';
import { TouchControls } from './TouchControls.tsx';
import { useBrief, useBriefs, useTurn, useVitals } from './use-play.ts';

/** Symbols of the scents, the same shapes as in the world. */
const SCENTS = { prey: 'dot', herb: 'leaf' } as const;

const BRIEF_MS = 1500;
/** A whole sentence takes longer to read, and news come when nobody expects them. */
const NOTE_MS = 3000;
const NEWS_MS = 5000;
/** More letters than this need the whole width of a small screen. */
const LONG = 38;
const AWARD_MS = 5000;
const VITALS = [
  ['hp', 'heart'],
  ['stamina', 'bolt'],
  ['hunger', 'prey'],
  ['energy', 'moon'],
] as const;

function noteText(note: Note, { atlas, limits }: Play): string {
  switch (note.kind) {
    case 'aim':
      return text('note.aim', { place: leadName(atlas, note.lead) });
    case 'prey': {
      const portions = portionText(note.portions);
      return text('note.prey', { thing: thingName(note.prey), portions });
    }
    case 'herb':
      return text('note.herb', { thing: thingName(note.herb) });
    case 'caught': {
      const catchOf = { thing: thingName(note.prey), portions: portionText(note.portions) };
      return text(note.isLying ? 'note.caughtLying' : 'note.caught', catchOf);
    }
    case 'drank': {
      const stamina = Math.round(note.stamina);
      return stamina > 0 ? text('note.drank', { stamina }) : text('note.drankPlain');
    }
    case 'missed':
    case 'drinking':
      return text(`note.${note.kind}`);
    case 'refused':
      return text(`note.${note.reason}`, { max: limits.herbs, cost: limits.jumpCost });
  }
}
const newsText = (news: News): string =>
  text(`news.${news.kind}`, {
    ...('day' in news && { day: news.day }),
    ...('portions' in news && { portions: portionText(news.portions) }),
  });

/** What the button of the current target does. */
function promptText(atlas: Play['atlas'], { target, thing, prey, herbs }: PlayView): string {
  if (target && isCat(atlas, target)) return text('hud.talk', { name: catOf(atlas, target).name });
  if (thing) return text(isHerb(thing) ? 'hud.gather' : 'hud.take', { thing: thingName(thing) });
  if (target === PILE && prey.length > 0) return text('hud.deliver');
  if (target === HEALER_DEN && herbs.length > 0) return text('hud.deliverHerbs');
  return target ? text('hud.look', { place: placeOf(atlas, target).name }) : '';
}

/** What the cat smells, as long as it follows its nose. */
const Scents = ({ view: { scent, smells } }: { view: PlayView }) => (
  <p role="status" className="scents">
    {scent === 'on' && (
      <>
        <Icon name="nose" />
        {smells.length === 0 && text('scent.none')}
        {smells.length > 0 && <span className="spoken">{text('scent.some')}</span>}
        {smells.map((kind) => (
          <span key={kind} className={`smell ${kind}`}>
            <Icon name={SCENTS[kind]} />
            {text(`scent.${kind}`)}
          </span>
        ))}
      </>
    )}
  </p>
);

/** Prey within a jump. Shows as well why the cat cannot jump now. */
function PouncePrompt({ play, view, label }: { play: Play; view: PlayView; label: string }) {
  const { quarry, jumpLock } = view;
  if (!quarry) return null;
  const cost = play.limits.jumpCost;
  return (
    <button
      type="button"
      className="prompt"
      aria-disabled={jumpLock !== undefined}
      onClick={() => {
        play.press('click', 'act');
        play.release('click');
      }}
    >
      <kbd>{label}</kbd>
      {jumpLock
        ? text(`note.${jumpLock}`, { cost })
        : text('hud.pounce', { thing: thingName(quarry), cost })}
    </button>
  );
}

/**
 * One achievement at a time. Under a panel or another message it is gone and then comes back
 * for its full time.
 */
function Award({ play, id, children }: { play: Play; id: Id; children: ReactNode }) {
  useEffect(() => {
    play.showAward(id);
    const timer = setTimeout(() => {
      play.dismissAward(id);
    }, AWARD_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [play, id]);
  const def = play.atlas.achievements.find((entry) => entry.id === id);
  return (
    def && (
      <>
        <strong>
          {children}
          {text('hud.award', { title: titleOf(def) })}
        </strong>
        <span>{text(def.textKey as TextKey)}</span>
      </>
    )
  );
}

export function Hud({
  play,
  view,
  bindings,
  minimap,
  isTaskFolded,
  onFoldTask,
  children,
}: {
  play: Play;
  view: PlayView;
  bindings: Bindings;
  minimap: boolean;
  isTaskFolded: boolean;
  onFoldTask: (isFolded: boolean) => void;
  /** Lies right above the controls. */
  children?: ReactNode;
}) {
  const root = useRef<HTMLElement>(null);
  const vitals = useVitals(play);
  const arrived = useBrief(view.zone, BRIEF_MS, { showFirst: true });
  const found = useBrief(view.found, BRIEF_MS);
  const note = useBrief(view.note, NOTE_MS);
  const isCovered = view.panel !== undefined || view.away;
  // Nobody asked for it, so nobody would miss what a panel has covered.
  const news = useBriefs(view.news, NEWS_MS, { hold: isCovered });
  const saved = useBrief(view.save === 'saved' ? view.save : undefined, 1000);
  const { warning } = view;
  // In the same order as below.
  const turn = useTurn(warning ?? view.blocked ?? found ?? note ?? news ?? arrived);
  const { atlas } = play;
  const { goal, target, award } = view;
  const measure = useCallback(() => {
    if (root.current) play.keepClear(coversOf(root.current, LASTING), !isCovered);
  }, [play, isCovered]);
  // Before the first picture of the world, then whenever a part comes, goes or grows. Under a
  // panel the buttons for the thumbs are gone, but the world behind it stays where it is, also
  // on the way back from the settings.
  useLayoutEffect(measure, [measure]);
  useLayoutEffect(() => {
    if (isCovered) return;
    const observer = new ResizeObserver(measure);
    for (const part of root.current?.querySelectorAll(LASTING) ?? []) observer.observe(part);
    if (root.current) observer.observe(root.current);
    return () => {
      observer.disconnect();
    };
  });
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
  else if (note) banner = noteText(note, play);
  else if (news) banner = newsText(news);
  else if (arrived) banner = zoneName(arrived);

  const { place, far } = leadOf(atlas, view);
  const goalText = place + far;
  const windText = text('hud.windTo', { direction: text(`direction.${view.wind as 0}`) });
  const { save } = view;
  const saveText =
    save === 'pending' || save === 'saving' || save === 'unsaved'
      ? text(`pause.${save}`)
      : saved && text('pause.saved');
  const disk = saveText && <Icon name="save" />;

  return (
    <main
      className="hud"
      ref={root}
      tabIndex={-1}
      aria-label={vitals.name}
      onClick={({ detail, nativeEvent }) => {
        // After a click the space bar jumps again instead of pressing the same button. Keys
        // press without a pointer and stay where they are.
        const { pointerType } = nativeEvent as globalThis.PointerEvent;
        if (pointerType || detail > 0) root.current?.focus({ preventScroll: true });
      }}
    >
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
          {view.isHeld && (
            <span className="clock-held">
              <Icon name="pause" />
              <span className="spoken">{text('hud.clockHeld')}</span>
            </span>
          )}
          <span className="weather">
            <Icon
              name={
                vitals.weather === 'clear' && isNight(vitals.minuteOfDay) ? 'moon' : vitals.weather
              }
            />
            <span className="weather-word">{text(`weather.${vitals.weather}`)}</span>
          </span>
          <span className="wind">
            <span className="weather-word" aria-hidden="true">
              {text('hud.wind')}
            </span>
            <Icon name="wind" turn={view.wind} />
            <span className="spoken">{windText}</span>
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
        <TaskBanner
          play={play}
          view={view}
          bindings={bindings}
          isFolded={isTaskFolded}
          onFold={onFoldTask}
        />
        {goal && (
          <button
            type="button"
            className="goal"
            aria-label={`${goalText}, ${text(`direction.${view.bearing as 0}`)}. ${text('hud.goalEnd')}`}
            onClick={() => {
              play.setGoal(undefined);
            }}
          >
            <Icon name="arrow" turn={view.bearing} />
            <span>{goalText}</span>
            <span aria-hidden="true">✕</span>
          </button>
        )}
        <p role="status" className="banner saving">
          {disk}
          {saveText}
        </p>
        {/* Where there is room for one of them only, the disk stands before the other. */}
        <p role="status" className={banner.length > LONG ? 'banner long' : 'banner'}>
          {banner && (
            <span key={turn}>
              {disk}
              {banner}
            </span>
          )}
        </p>
        <p role="status" className="banner award">
          {award !== undefined && !banner && (
            <Award play={play} id={award}>
              {disk}
            </Award>
          )}
        </p>
      </div>
      {children}

      <div className="hud-bottom">
        <div className="prompts">
          <Scents view={view} />
          {!view.touch && <PouncePrompt play={play} view={view} label={bindings.act.label} />}
          {target && view.panel !== 'talk' && (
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
        </div>
        {view.touch && !view.panel && !view.away && <TouchControls play={play} view={view} />}
      </div>
    </main>
  );
}
