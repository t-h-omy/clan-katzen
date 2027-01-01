import type { ReactNode } from 'react';
import { useState } from 'react';
import type { TextKey } from '../../game/content/de.ts';
import { text } from '../../game/content/de.ts';
import type { Id } from '../../game/core/ids.ts';
import { REPORT, runningQuests } from '../../game/core/quests.ts';
import type { Bindings } from '../bindings.ts';
import { catOf } from './cats.ts';
import { Panel } from './Panel.tsx';
import { leadName } from './places.ts';
import type { Play, PlayView } from './port.ts';
import type { Task } from './tasks.ts';
import { aheadOf, hintOf, labelOf, objectivesSoFar, progressOf, titleOf } from './tasks.ts';

function Line({ isMet, label, children }: { isMet: boolean; label: string; children?: ReactNode }) {
  return (
    <li className={isMet ? 'met' : undefined}>
      <span>
        <span aria-hidden="true">{isMet ? '✓ ' : '○ '}</span>
        {label}
        <span className="spoken">{`, ${text(isMet ? 'quests.met' : 'quests.open')}`}</span>
      </span>
      {children}
    </li>
  );
}

function Quest({
  play,
  view,
  task,
  bindings,
  onFollow,
}: {
  play: Play;
  view: PlayView;
  task: Task;
  bindings: Bindings;
  onFollow: (objective?: Id) => void;
}) {
  const { quest, def } = task;
  const { report } = def;
  const measure = progressOf(task);
  const aims = play.aims(quest.id);
  // The own mark leads elsewhere.
  const isFollowed = view.followed === quest.id && !view.goal;
  const route = (objective: Id, label: string) =>
    aims.includes(objective) && (
      <button
        type="button"
        aria-pressed={isFollowed && view.aim === objective}
        aria-label={text('map.showTo', { place: label })}
        onClick={() => {
          onFollow(objective);
        }}
      >
        {text('map.show')}
      </button>
    );
  return (
    <li className="quest">
      <h4>{titleOf(def)}</h4>
      <p className="note">{text('quests.from', { name: catOf(play.atlas, def.giver).name })}</p>
      <p>
        {hintOf(task, bindings, view.touch)}
        {measure?.kind === 'count' && (
          <span className="task-count">{` ${String(measure.done)}/${String(measure.of)}`}</span>
        )}
      </p>
      <ul>
        {objectivesSoFar(task).map(({ objective, isMet }) => (
          <Line key={objective.id} isMet={isMet} label={labelOf(objective)}>
            {!isMet && route(objective.id, labelOf(objective))}
          </Line>
        ))}
        {quest.status === 'ready' && report && (
          <Line isMet={false} label={labelOf(report)}>
            {route(REPORT, labelOf(report))}
          </Line>
        )}
      </ul>
      <button
        type="button"
        aria-pressed={isFollowed}
        onClick={() => {
          onFollow();
        }}
      >
        {text('quests.track')}
      </button>
    </li>
  );
}

/** What the clan has asked of the player, and what has come of it. */
export function QuestBook({
  play,
  view,
  bindings,
}: {
  play: Play;
  view: PlayView;
  bindings: Bindings;
}) {
  const { atlas } = play;
  const [message, setMessage] = useState('');
  const running = runningQuests(view.quests, atlas.quests);
  const ahead = aheadOf(atlas, view.quests);
  const done = atlas.quests.filter(({ id }) =>
    Object.values(view.quests).some(({ defId, status }) => defId === id && status === 'completed'),
  );
  const close = () => {
    play.close('quests');
  };
  const follow = (quest: Id, objective?: Id) => {
    if (!play.follow(quest, objective)) return;
    // Pinning takes the own mark away, so this is where the quest goes on.
    const { lead } = play.view();
    setMessage(lead ? text('quests.leads', { place: leadName(atlas, lead) }) : text('note.noAim'));
  };
  return (
    <Panel
      title={text('quests.title')}
      onClose={close}
      footer={
        <>
          <button
            type="button"
            data-first-focus={view.closed === 'help' ? '' : undefined}
            onClick={() => {
              play.open('help');
            }}
          >
            {text('help.title')}
          </button>
          <button type="button" data-first-focus="" onClick={close}>
            {text('panel.close')}
          </button>
        </>
      }
    >
      <p role="status" className="message">
        {message}
      </p>
      {view.isHeld && <p className="notice">{text('hud.held')}</p>}
      {running.length > 0 ? (
        <>
          <h3>{text('quests.training')}</h3>
          <ul className="quests">
            {running.map((task) => (
              <Quest
                key={task.quest.id}
                play={play}
                view={view}
                task={task}
                bindings={bindings}
                onFollow={(objective) => {
                  follow(task.quest.id, objective);
                }}
              />
            ))}
          </ul>
        </>
      ) : (
        !ahead && <p>{text('quests.none')}</p>
      )}
      {ahead && (
        <>
          <h3>{text('quests.next')}</h3>
          <ul className="quests">
            <li className="quest">
              <h4>{titleOf(ahead)}</h4>
              <p className="note">
                {text('quests.from', { name: catOf(atlas, ahead.giver).name })}
              </p>
              <p>{text('quests.ahead')}</p>
            </li>
          </ul>
        </>
      )}
      {done.length > 0 && (
        <>
          <h3>{text('quests.completed')}</h3>
          <ul className="quests">
            {done.map((def) => (
              <Line key={def.id} isMet label={titleOf(def)} />
            ))}
          </ul>
        </>
      )}
      {view.achievements.length > 0 && (
        <>
          <h3>{text('quests.achievements')}</h3>
          <ul className="quests">
            {view.achievements.map(({ id, day }) => {
              const def = atlas.achievements.find((entry) => entry.id === id);
              return (
                def && (
                  <li key={id} className="quest">
                    <h4>{titleOf(def)}</h4>
                    <p>{text(def.textKey as TextKey)}</p>
                    <p className="note">{text('hud.day', { day })}</p>
                  </li>
                )
              );
            })}
          </ul>
        </>
      )}
    </Panel>
  );
}
