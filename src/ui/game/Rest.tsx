import { useState } from 'react';
import { text } from '../../game/content/de.ts';
import type { RestMode } from '../../game/core/commands.ts';
import type { Id } from '../../game/core/ids.ts';
import { clockText } from '../time.ts';
import { DayReport, reportTitle } from './DayReport.tsx';
import { Panel } from './Panel.tsx';
import type { Play, PlayView, RestAnswer, RestChoices as Choices, WakeReport } from './port.ts';
import { canRetry, reasonOf } from './saving.tsx';
import { aheadOf, titleOf } from './tasks.ts';

/** Shortest first, so a tired cat loses no more of its day than needed. */
const SHORTEST = ['nap', 'evening', 'gathering', 'night'] as const satisfies readonly RestMode[];
/** After the last lesson of the day nothing is left to be missed. */
const LONGEST = ['night', 'evening', 'nap', 'gathering'] as const satisfies readonly RestMode[];
const modesOf = ({ isDayDone }: Choices): readonly RestMode[] => (isDayDone ? LONGEST : SHORTEST);

/** The rest to lead to. None if each would harm the cat or miss a gathering. */
export const bestRest = (choices: Choices): RestMode | undefined =>
  modesOf(choices).find((mode) => {
    const answer = choices[mode];
    return answer.ok && !answer.danger && !answer.missesMeeting;
  });

/** The rest that gets the focus by itself, best or not. */
export const firstRest = (choices: Choices): RestMode | undefined =>
  modesOf(choices).find((mode) => choices[mode].ok);

function Choice({
  mode,
  answer,
  isBest,
  onChoose,
}: {
  mode: RestMode;
  answer: RestAnswer;
  isBest: boolean;
  onChoose: () => void;
}) {
  const id = `rest-${mode}`;
  const warnings = answer.ok
    ? [answer.missesMeeting && 'rest-meeting', answer.danger && `${id}-danger`]
    : [];
  let note: string | undefined;
  if (!answer.ok) note = text(`rest.${answer.reason}`);
  // A cat that would not wake up has no waking time.
  else if (answer.danger !== 'fatal') {
    const { day, minuteOfDay, energy } = answer;
    note = text(`rest.${mode}Hint`, { day, time: clockText(minuteOfDay), energy });
  }
  return (
    <div className="stack">
      {answer.ok && answer.danger && (
        <p className="notice" id={`${id}-danger`}>
          {text(`rest.${answer.danger}`)}
        </p>
      )}
      <button
        type="button"
        className={isBest ? 'primary' : undefined}
        disabled={!answer.ok}
        aria-describedby={[...warnings, note && id].filter(Boolean).join(' ')}
        onClick={onChoose}
      >
        {text(`rest.${mode}`)}
      </button>
      {note && (
        <p className="note" id={id}>
          {note}
        </p>
      )}
    </div>
  );
}

/** Rests at the den, inside its place panel. The game stands still meanwhile. */
export function RestChoices({ play, choices }: { play: Play; choices: Choices }) {
  const [failed, setFailed] = useState(false);
  const { night } = choices;
  const best = bestRest(choices);
  return (
    <div className="rest-choices">
      {night.ok && night.missesMeeting && (
        <p className="notice" id="rest-meeting">
          {text('rest.meeting')}
        </p>
      )}
      {/* Only the night says why it is not possible. */}
      {SHORTEST.filter((mode) => mode === 'night' || choices[mode].ok).map((mode) => (
        <Choice
          key={mode}
          mode={mode}
          answer={choices[mode]}
          isBest={mode === best}
          onChoose={() => {
            setFailed(!play.rest(mode));
          }}
        />
      ))}
      {failed && (
        <p role="alert" className="problem">
          {text('rest.failed')}
        </p>
      )}
    </div>
  );
}

const STAT_KEYS = { hp: 'hud.hp', hunger: 'hud.hunger', energy: 'hud.energy' } as const;
const SAVE_KEYS = {
  pending: 'wake.pending',
  saving: 'pause.saving',
  saved: 'wake.saved',
} as const;
const TITLES = {
  night: 'wake.title',
  nap: 'wake.titleShort',
  gathering: 'wake.titleShort',
  evening: 'wake.titleEvening',
} as const;

/** The lesson that this night has finished, and what comes of it. */
function LessonDone({ play, view, lesson }: { play: Play; view: PlayView; lesson: Id }) {
  const { quests } = play.atlas;
  const done = quests.find(({ id }) => id === lesson);
  const ahead = aheadOf(play.atlas, view.quests);
  return (
    <div className="lesson-done" id="wake-lesson">
      <p className="task-met">{text('wake.lesson', { lesson: done ? titleOf(done) : '' })}</p>
      {ahead && <p>{text('wake.ahead', { lesson: titleOf(ahead) })}</p>}
    </div>
  );
}

/** Shown after a rest. A new day reports the last one and saves while this holds the game. */
export function WakePanel({ play, view, wake }: { play: Play; view: PlayView; wake: WakeReport }) {
  const { save, problem, report } = view;
  const close = () => {
    play.close('rest');
  };
  const emergency = text('pause.emergency');
  const wayOut = () =>
    canRetry(view)
      ? text('wake.retry', { retry: text('common.retry'), emergency })
      : text('wake.rescue', { emergency });
  return (
    <Panel
      title={text(TITLES[wake.mode])}
      describedBy={['wake-time', wake.lesson && 'wake-lesson', wake.hunger && 'wake-hunger']
        .filter(Boolean)
        .join(' ')}
      tone="night"
      onClose={close}
      footer={
        <>
          <button type="button" className="primary" data-first-focus="" onClick={close}>
            {text(wake.newDay ? 'report.begin' : 'common.next')}
          </button>
          {/* Stays, unlike the short message in the HUD, so nothing moves under a finger. */}
          {wake.newDay && (
            <p role="status" className="message">
              {(save === 'pending' || save === 'saving' || save === 'saved') &&
                text(SAVE_KEYS[save])}
            </p>
          )}
        </>
      }
    >
      <p className="wake-time" id="wake-time">
        {text('wake.time', { day: wake.day, time: clockText(wake.minuteOfDay) })}
      </p>
      {wake.newDay && (
        <p role="alert" className="problem">
          {save === 'unsaved' &&
            problem &&
            [text('pause.unsaved'), reasonOf(problem), wayOut()].join(' ')}
        </p>
      )}
      {wake.lesson !== undefined && <LessonDone play={play} view={view} lesson={wake.lesson} />}
      {wake.changes.length > 0 && (
        <dl className="figures">
          {wake.changes.map(({ stat, before, after }) => (
            <div key={stat}>
              <dt>{text(STAT_KEYS[stat])}</dt>
              <dd>
                <span aria-hidden="true">{`${String(before)} → ${String(after)}`}</span>
                <span className="spoken">{text('wake.change', { before, after })}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {wake.hunger && (
        <p className="notice" id="wake-hunger">
          {text(`wake.${wake.hunger}`)}
        </p>
      )}
      {wake.newDay && report && (
        <>
          <h3>{reportTitle(report)}</h3>
          <DayReport report={report} />
        </>
      )}
      {wake.newDay && play.supply().forecast.emergency && (
        <p className="notice">{text('news.emergency')}</p>
      )}
    </Panel>
  );
}
