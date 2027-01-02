import { memo } from 'react';
import { text } from '../../game/content/de.ts';
import type { Bindings, Key } from '../bindings.ts';
import { Bar } from './Bar.tsx';
import { Icon } from './icons.tsx';
import { leadOf } from './places.ts';
import type { Play, PlayView } from './port.ts';
import { sameFor } from './same.ts';
import { hintOf, progressOf, taskOf } from './tasks.ts';

const TASK_SEEN = [
  ...(['quests', 'followed', 'goal', 'touch', 'isSneakHeld'] as const),
  ...(['lead', 'via', 'distance', 'bearing'] as const),
] as const;

/**
 * The task while the first lesson brings one control after the other: a single sentence, an
 * arrow to where it goes on and what has been done. There is nothing to open or to fold. An own
 * mark from the map has its arrow beside its own name.
 */
export const FirstTask = memo(function FirstTask({
  play,
  view,
  bindings,
}: {
  play: Play;
  view: Pick<PlayView, (typeof TASK_SEEN)[number]>;
  bindings: Bindings;
}) {
  const task = taskOf(play.atlas, view.quests, view.followed);
  if (!task) return null;
  const measure = progressOf(task);
  const { place, far } = leadOf(play.atlas, view);
  const isLed = view.lead !== undefined && view.goal === undefined;
  return (
    <section className="task first" aria-label={text('quests.title')}>
      {isLed && <Icon name="arrow" turn={view.bearing} />}
      <div>
        <p role="status">{hintOf(task, bindings, view)}</p>
        {isLed && <p className="spoken">{place + far}</p>}
        {measure?.kind === 'share' && <Bar share={measure.share} />}
        {measure?.kind === 'count' && (
          <p className="steps">
            <span className="spoken">
              {text('hud.value', { value: measure.done, max: measure.of })}
            </span>
            {Array.from({ length: measure.of }, (_, at) => (
              <span key={at} className={at < measure.done ? 'step done' : 'step'} />
            ))}
          </p>
        )}
      </div>
    </section>
  );
}, sameFor(TASK_SEEN));

/** Four keys as they lie next to each other. */
const Cross = ({ up, left, down, right }: Record<'up' | 'left' | 'down' | 'right', string>) => (
  <span className="cross">
    {[up, left, down, right].map((label) => (
      <kbd key={label}>{label}</kbd>
    ))}
  </span>
);

const KEYS_SEEN = ['wanted', 'touch'] as const;
/**
 * The keys of what the lesson asks for. The sentence of the task says the same in words. What
 * a jump or a talk needs stands in their own prompts.
 */
export const KeyHint = memo(function KeyHint({
  view: { wanted, touch },
  bindings,
}: {
  view: Pick<PlayView, (typeof KEYS_SEEN)[number]>;
  bindings: Bindings;
}) {
  const label = ({ label: name }: Key) => name;
  if (touch) return null;
  if (wanted === 'move') {
    return (
      <div className="key-hint" aria-hidden="true">
        <Cross up="↑" left="←" down="↓" right="→" />
        {text('hud.or')}
        <Cross
          up={label(bindings.up)}
          left={label(bindings.left)}
          down={label(bindings.down)}
          right={label(bindings.right)}
        />
      </div>
    );
  }
  if (wanted !== 'sneak' && wanted !== 'scent') return null;
  return (
    <div className="key-hint" aria-hidden="true">
      <kbd>{label(bindings[wanted])}</kbd>
      <span>{text(`action.${wanted}`)}</span>
    </div>
  );
}, sameFor(KEYS_SEEN));
