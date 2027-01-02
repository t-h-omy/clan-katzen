import type { ReactNode } from 'react';
import { useEffect, useLayoutEffect, useRef } from 'react';
import type { TextKey } from '../../game/content/de.ts';
import { text } from '../../game/content/de.ts';
import type { Feature } from '../../game/core/content.ts';
import type { Id } from '../../game/core/ids.ts';
import type { Bindings } from '../bindings.ts';
import { useLasting } from '../use-lasting.ts';
import { Clock } from './Clock.tsx';
import { FirstTask, KeyHint } from './FirstLesson.tsx';
import { Icon } from './icons.tsx';
import { Minimap } from './Minimap.tsx';
import { leadName, leadOf, placeOf, zoneName } from './places.ts';
import type { News, Note, Play, PlayView } from './port.ts';
import { Prompts } from './Prompts.tsx';
import { Status } from './Status.tsx';
import { TaskBanner } from './TaskBanner.tsx';
import { titleOf } from './tasks.ts';
import { portionText, thingName } from './things.tsx';
import { TouchControls } from './TouchControls.tsx';
import { useCovers } from './use-covers.ts';
import { useBrief, useBriefs, useTurn, useVitals } from './use-play.ts';

const BRIEF_MS = 1500;
/** A whole sentence takes longer to read, and news come when nobody expects them. */
const NOTE_MS = 3000;
const NEWS_MS = 5000;
/** More letters than this need the whole width of a small screen. */
const LONG = 38;
const AWARD_MS = 5000;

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
          <span>{text('hud.award', { title: titleOf(def) })}</span>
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
  const { goal, award } = view;
  const has = (feature: Feature) => view.known.includes(feature);
  // Until the cat has its name there is only the lesson: no clock, no map, no news of the clan.
  const isFirst = !has('clan');
  useCovers(root, play, isCovered);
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
  else if (found && !isFirst) banner = text('hud.found', { place: placeOf(atlas, found).name });
  else if (note) banner = noteText(note, play);
  else if (news && !isFirst) banner = newsText(news);
  else if (arrived && !isFirst) banner = zoneName(arrived);

  const { place, far } = leadOf(atlas, view);
  const goalText = place + far;
  const { save } = view;
  const isSaving = save === 'pending' || save === 'saving';
  const isSlow = useLasting(isSaving);
  // Nobody needs to know in the first lesson, as long as the game does not stand still for it.
  const saveText =
    save === 'unsaved' || (isSaving && (!isFirst || isSlow))
      ? text(`pause.${save}`)
      : saved && !isFirst && text('pause.saved');
  const disk = saveText && <Icon name="save" />;

  return (
    <main
      className={isFirst ? 'hud first' : 'hud'}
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
      <Status
        play={play}
        view={view}
        name={vitals.name}
        hp={vitals.hp}
        stamina={vitals.stamina}
        hunger={vitals.hunger}
        energy={vitals.energy}
      />

      <section className="hud-side">
        {!isFirst && (
          <Clock
            day={vitals.day}
            season={vitals.season}
            minuteOfDay={vitals.minuteOfDay}
            weather={vitals.weather}
            isHeld={view.isHeld}
            wind={view.wind}
          />
        )}
        <div className="hud-buttons">
          {!isFirst && (
            <>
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
            </>
          )}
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
        {isFirst ? (
          <FirstTask play={play} view={view} bindings={bindings} />
        ) : (
          <TaskBanner
            play={play}
            view={view}
            bindings={bindings}
            isFolded={isTaskFolded}
            onFold={onFoldTask}
          />
        )}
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
          {saveText && <span>{saveText}</span>}
        </p>
        {/* Where there is room for one of them only, the disk stands before the other. */}
        <p role="status" className={banner.length > LONG ? 'banner long' : 'banner'}>
          {banner && (
            <span key={turn}>
              {disk}
              <span>{banner}</span>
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
        <Prompts play={play} view={view} bindings={bindings} />
        {!view.panel && !view.away && (
          <>
            <KeyHint view={view} bindings={bindings} />
            {view.touch && (
              <TouchControls
                play={play}
                view={view}
                pull={view.wanted === 'move' && !goal ? view.bearing : undefined}
              />
            )}
          </>
        )}
      </div>
    </main>
  );
}
