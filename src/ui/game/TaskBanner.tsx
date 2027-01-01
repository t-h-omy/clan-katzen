import { text } from '../../game/content/de.ts';
import type { Bindings } from '../bindings.ts';
import { Icon } from './icons.tsx';
import { leadText } from './places.ts';
import type { Play, PlayView } from './port.ts';
import { hintOf, metText, progressOf, taskOf, titleOf } from './tasks.ts';
import { useBrief } from './use-play.ts';

const MET_MS = 1500;

/**
 * What to do next and where. It opens the questbook. Folded, or while the arrow leads to the
 * player's own mark, it takes a single line. What has just been done stays for its moment,
 * even if nothing comes after it.
 */
export function TaskBanner({
  play,
  view,
  bindings,
  isFolded,
  onFold,
}: {
  play: Play;
  view: PlayView;
  bindings: Bindings;
  isFolded: boolean;
  onFold: (isFolded: boolean) => void;
}) {
  const { atlas } = play;
  const { quests, followed, goal, lead, isHeld, progress } = view;
  // Nobody sees it under a panel, so its moment begins afterwards.
  const news = useBrief(progress, MET_MS, { hold: view.panel !== undefined || view.away });
  const task = taskOf(atlas, quests, followed);
  const newsOf = news && taskOf(atlas, quests, news.quest);
  const met = news && newsOf ? metText(newsOf, news.objective) : undefined;
  if (!task && !isHeld && !met) return null;

  const isShort = isFolded || goal !== undefined;
  const hint = task && hintOf(task, bindings, view.touch);
  const measure = task && progressOf(task);
  const count = measure?.kind === 'count' && (
    <span className="task-count">{`${String(measure.done)}/${String(measure.of)}`}</span>
  );
  const share = measure?.kind === 'share' ? measure.share : undefined;
  const isLed = task && lead && !goal;
  return (
    <section className={isShort ? 'task short' : 'task'} aria-label={text('quests.title')}>
      <button
        type="button"
        className="task-open"
        onClick={() => {
          play.open('quests');
        }}
      >
        <span className="spoken">{`${text('hud.openQuests')}: `}</span>
        {task && !(isShort && (isLed || met)) && (
          <span className="task-title">{titleOf(task.def)}</span>
        )}
        {task && !isShort && (
          <span className="task-hint">
            {hint} {count}
          </span>
        )}
        {isHeld && <span className="task-held">{text('hud.held')}</span>}
        {met ? (
          <span className="task-met">{met}</span>
        ) : (
          (isLed || share !== undefined || (isShort && count)) && (
            <span className="task-aim">
              {isLed && (
                <>
                  <Icon name="arrow" turn={view.bearing} />
                  <span className="task-lead">{leadText(atlas, view)}</span>
                </>
              )}
              {share !== undefined && (
                <span className="bar" aria-hidden="true">
                  <span style={{ width: `${String(share * 100)}%` }} />
                </span>
              )}
              {isShort && count}
            </span>
          )
        )}
      </button>
      {task && goal === undefined && (
        <button
          type="button"
          className="task-fold"
          aria-expanded={!isFolded}
          aria-label={text(isFolded ? 'hud.unfoldTask' : 'hud.foldTask')}
          onClick={() => {
            onFold(!isFolded);
          }}
        >
          <Icon name="fold" turn={isFolded ? 4 : 0} />
        </button>
      )}
      {/* Without the distance, which changes with every tile. */}
      <p role="status" className="spoken">
        {met ?? hint}
      </p>
    </section>
  );
}
