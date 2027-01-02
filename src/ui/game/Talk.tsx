import type { ReactNode } from 'react';
import type { TextKey } from '../../game/content/de.ts';
import { text } from '../../game/content/de.ts';
import { aimOf } from '../aim.ts';
import type { Bindings } from '../bindings.ts';
import { Portrait } from '../cat.tsx';
import { catOf } from './cats.ts';
import { Icon } from './icons.tsx';
import { Panel } from './Panel.tsx';
import type { Play, PlayView, TalkEnd, TalkPage } from './port.ts';
import { canRetry, troubleOf, useExport, useLeaving } from './saving.tsx';
import { titleOf } from './tasks.ts';

const signed = (change: number) => (change < 0 ? `−${String(-change)}` : `+${String(change)}`);

/** Acts for a press that began on this very page. The last page may have gone under the finger. */
function PageButton({
  aim,
  isFirst = false,
  hint,
  lockedBy,
  onPress,
  children,
}: {
  aim: string;
  /** The usual way on. It has the focus and lies at the end, where the last one was. */
  isFirst?: boolean;
  /** Key that presses it. */
  hint?: string | undefined;
  /** Element that says why it is not possible now. */
  lockedBy?: string | undefined;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={isFirst ? 'primary next' : undefined}
      data-first-focus={isFirst ? '' : undefined}
      data-aim={aim}
      aria-disabled={lockedBy !== undefined || undefined}
      aria-describedby={lockedBy}
      onClick={(event) => {
        if (lockedBy === undefined && (aimOf(event) ?? aim) === aim) onPress();
      }}
    >
      {hint !== undefined && <kbd>{hint}</kbd>}
      <span>{children}</span>
    </button>
  );
}

/** One page of what a cat says. Its last one may ask or let the player share a meal. */
export function TalkPanel({
  play,
  view,
  talk,
  name,
  bindings,
}: {
  play: Play;
  view: PlayView;
  talk: TalkPage;
  /** What the player is called now. */
  name: string;
  bindings: Bindings;
}) {
  const { turn, page, pages, options, meal, bond, reputation } = talk;
  const cat = catOf(play.atlas, talk.speaker);
  const partner = catOf(play.atlas, talk.npc);
  const aim = String(turn);
  const first = options.find(({ lock }) => lock === undefined);
  const enter = view.touch ? undefined : text('key.enter');
  // Tab moves on to the next button instead of turning the page.
  const { code, label } = bindings.interact;
  const key = code === 'Tab' ? enter : label;
  const gains = [
    bond !== 0 && text('dialog.bond', { name: partner.name, change: signed(bond) }),
    reputation !== 0 && text('dialog.reputation', { change: signed(reputation) }),
  ].filter(Boolean);
  return (
    <Panel
      title={cat.name}
      picture={<Portrait look={cat.look} isYoung={cat.isYoung} />}
      subtitle={
        <p className="talk-line note">
          <span id="talk-role">{cat.role}</span>
          {pages > 1 && (
            <span>
              <span aria-hidden="true">{`${String(page)}/${String(pages)}`}</span>
              <span className="spoken">{text('dialog.page', { page, pages })}</span>
            </span>
          )}
        </p>
      }
      describedBy="talk-role talk-words"
      tone="talk"
      page={turn}
      onRoom={play.leaveRoom}
      onClose={() => {
        play.close('talk');
      }}
      extra={
        talk.card === 'name' && (
          <div className="name-card">
            <Portrait look={play.look} />
            <p>
              <strong>{name}</strong>
              <span>
                <Icon name={view.rank} />
                {text(`rank.${view.rank}`)}
              </span>
            </p>
          </div>
        )
      }
      footer={
        options.length > 0 ? (
          [...options].reverse().map((option) => (
            <PageButton
              key={option.id}
              aim={`${aim}/${option.id}`}
              isFirst={option === first}
              hint={option === first ? enter : undefined}
              lockedBy={option.lock && `lock-${option.id}`}
              onPress={() => {
                play.answer(option.id);
              }}
            >
              {text(option.label)}
            </PageButton>
          ))
        ) : (
          <>
            {page < pages - 1 && (
              <PageButton aim={aim} onPress={play.skipTalk}>
                {text('dialog.skip')}
              </PageButton>
            )}
            {meal === 'possible' && (
              <PageButton aim={aim} onPress={play.share}>
                {text('dialog.share')}
              </PageButton>
            )}
            <PageButton
              key="next"
              aim={aim}
              isFirst
              hint={view.touch ? undefined : key}
              onPress={play.turnPage}
            >
              {text('common.next')}
            </PageButton>
          </>
        )
      }
    >
      {/* The first page belongs to the title. Later ones are read out as they come. */}
      <div aria-live="polite" aria-atomic="true">
        <span className="spoken">{`${cat.name}: `}</span>
        <p id="talk-words" className="talk-words">
          {text(talk.text as TextKey, { currentName: name, apprenticeName: play.apprenticeName })}
        </p>
      </div>
      {options.map(
        ({ id, label, lock }) =>
          lock && (
            <p key={id} id={`lock-${id}`} className="note">
              {`${text(label)}: ${text(lock)}`}
            </p>
          ),
      )}
      {meal === 'over' && <p className="note">{text('dialog.hasEaten', { name: partner.name })}</p>}
      <p role="status" className="message gains">
        {gains.join(' · ')}
      </p>
    </Panel>
  );
}

const SAVE_KEYS = {
  pending: 'pause.pending',
  saving: 'pause.saving',
  saved: 'pause.saved',
} as const;

/** A quest has been reported. The game goes on once that is on disk. */
export function DonePanel({
  play,
  view,
  talk,
  onLeave,
}: {
  play: Play;
  view: PlayView;
  talk: TalkEnd;
  onLeave: () => void;
}) {
  const { save, problem, mustSave } = view;
  const { exported, exportNow } = useExport(play);
  const { leave, question } = useLeaving(play, onLeave);
  const def = play.atlas.quests.find(({ id }) => id === view.quests[talk.quest]?.defId);
  const isStuck = mustSave && save === 'unsaved';
  const close = () => {
    play.close('talk');
  };
  let status = '';
  if (isStuck) status = exported === 'done' ? text('pause.exported') : '';
  else if (save === 'pending' || save === 'saving' || save === 'saved') {
    status = text(SAVE_KEYS[save]);
  }
  return (
    <>
      <Panel
        title={text('quests.done')}
        describedBy="done-quest"
        onClose={mustSave ? undefined : close}
        footer={
          isStuck ? (
            <>
              {canRetry(view) && (
                <button
                  key="retry"
                  type="button"
                  className="primary"
                  data-first-focus=""
                  onClick={() => void play.save()}
                >
                  {text('common.retry')}
                </button>
              )}
              <button
                type="button"
                data-first-focus={canRetry(view) ? undefined : ''}
                onClick={exportNow}
              >
                {text('pause.emergency')}
              </button>
              <button type="button" onClick={leave}>
                {text('common.mainMenu')}
              </button>
            </>
          ) : (
            <button
              key="next"
              type="button"
              className="primary next"
              data-first-focus=""
              // Keeps the focus for the moment that the save takes.
              aria-disabled={mustSave}
              onClick={() => {
                if (!mustSave) close();
              }}
            >
              {text('common.next')}
            </button>
          )
        }
      >
        <p id="done-quest" className="done-quest">
          <span aria-hidden="true">✓</span> {def && titleOf(def)}
        </p>
        <p role="status" className="message">
          {status}
        </p>
        <p role="alert" className="problem">
          {isStuck && troubleOf(problem, exported)}
        </p>
      </Panel>
      {question}
    </>
  );
}
