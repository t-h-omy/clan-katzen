import { text } from '../../game/content/de.ts';
import { Portrait } from '../cat.tsx';
import { Toggle } from '../parts.tsx';
import { catOf } from './cats.ts';
import { Icon } from './icons.tsx';
import { Panel } from './Panel.tsx';
import type { Hint, Play, PlayView } from './port.ts';

/** Those that change something in this version of the game. */
const AIDS = ['huntAssist', 'aimAssist'] as const;

function AidToggle({
  play,
  view,
  aid,
}: {
  play: Play;
  view: PlayView;
  aid: (typeof AIDS)[number];
}) {
  return (
    <Toggle
      label={text(`assist.${aid}`)}
      hint={text(`assist.${aid}.text`)}
      checked={view.settings[aid]}
      onChange={(on) => {
        play.setAids({ [aid]: on });
      }}
    />
  );
}

/** The aids of this game. They can change at any time. */
export function AidsPanel({ play, view }: { play: Play; view: PlayView }) {
  const close = () => {
    play.close('aids');
  };
  return (
    <Panel
      title={text('aids.title')}
      onClose={close}
      footer={
        <button type="button" onClick={close}>
          {text('panel.close')}
        </button>
      }
    >
      <p>{text('aids.text')}</p>
      <div className="options card">
        {AIDS.map((aid) => (
          <AidToggle key={aid} play={play} view={view} aid={aid} />
        ))}
      </div>
    </Panel>
  );
}

function whereText({ isGone, distance: tiles, bearing }: Hint): string {
  const direction = text(`direction.${bearing as 0}`);
  if (tiles < 2) return text(isGone ? 'coach.goneNear' : 'coach.near', { direction });
  return text(isGone ? 'coach.gone' : 'coach.there', { direction, tiles });
}

/**
 * After every third miss the mentor shows where the prey is and offers an aid. Catching it
 * stays up to the player.
 */
export function CoachPanel({ play, view }: { play: Play; view: PlayView }) {
  const hint = play.hint();
  const close = () => {
    play.close('coach');
  };
  if (!hint) return null;
  const mentor = catOf(play.atlas, hint.npc);
  return (
    <Panel
      title={mentor.name}
      picture={<Portrait look={mentor.look} />}
      subtitle={<p className="note">{mentor.role}</p>}
      describedBy="coach-words coach-where coach-how"
      unasked
      onClose={close}
      footer={
        <button type="button" className="primary" data-first-focus="" onClick={close}>
          {text('common.next')}
        </button>
      }
    >
      <p id="coach-words" className="talk-words">
        {text(hint.isAgain ? 'coach.again' : 'coach.words')}
      </p>
      <p id="coach-where" className="coach-where">
        <Icon name="arrow" turn={hint.bearing} />
        <span>{whereText(hint)}</span>
      </p>
      <div className="options card">
        <AidToggle play={play} view={view} aid="huntAssist" />
      </div>
      <p id="coach-how">{text('coach.how')}</p>
      <p className="note">{text('coach.later')}</p>
    </Panel>
  );
}
