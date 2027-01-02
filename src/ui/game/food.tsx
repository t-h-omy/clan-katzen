import type { ReactNode } from 'react';
import { useState } from 'react';
import { text } from '../../game/content/de.ts';
import { calendarAt } from '../../game/core/clock.ts';
import type { Id } from '../../game/core/ids.ts';
import type { PreyItem } from '../../game/core/state.ts';
import { Confirm } from '../parts.tsx';
import { Icon } from './icons.tsx';
import type { HandCommand, MealDoubts, Play, PlayView } from './port.ts';
import { portionText, thingName, ThingPicture } from './things.tsx';

/** What came of the last action. The turn tells equal answers apart. */
interface Answer {
  text: string;
  turn: number;
}

/**
 * Carries out what the buttons of a panel say. `status` tells what came of it, and
 * `question` asks before a meal that the cat may regret.
 */
export function useHands(play: Play) {
  const [status, setStatus] = useState<Answer>({ text: '', turn: 0 });
  const [asked, setAsked] = useState<{ item: Id; doubts: MealDoubts }>();
  /** `told` is read afterwards, so it can name the new values. */
  const handle = (command: HandCommand, told: () => string) => {
    const answer = play.handle(command) ? told() : text('bag.failed');
    setStatus(({ turn }) => ({ text: answer, turn: turn + 1 }));
  };
  const eat = (item: Id, confirmed: boolean) => {
    handle({ type: 'EatPortion', item, confirmed }, () =>
      text('bag.ate', { hunger: play.vitals().hunger }),
    );
  };
  return {
    status,
    handle,
    eat: (item: Id, from: 'bag' | 'pile') => {
      const doubts = play.supply().doubts[from];
      if (doubts.short || doubts.full) setAsked({ item, doubts });
      else eat(item, false);
    },
    deposit: (items: Id[]) => {
      const before = play.view().pile;
      handle({ type: 'DepositPrey', items }, () => {
        const { pile, prey } = play.view();
        const told = text('supply.deposited', { portions: portionText(pile - before) });
        const stays = prey.some(({ id }) => items.includes(id));
        return stays ? `${told} ${text('bag.stays')}` : told;
      });
    },
    question: asked && (
      <Confirm
        title={text('meal.title')}
        confirm={text('meal.confirm')}
        onConfirm={() => {
          setAsked(undefined);
          eat(asked.item, true);
        }}
        onCancel={() => {
          setAsked(undefined);
        }}
      >
        <div className="stack">
          {asked.doubts.short && <p>{text('meal.short')}</p>}
          {asked.doubts.penalty > 0 && (
            <p>{text('meal.penalty', { penalty: asked.doubts.penalty })}</p>
          )}
          {asked.doubts.full && <p>{text('meal.full')}</p>}
        </div>
      </Confirm>
    ),
  };
}

/** Tells what came of the last action. A new node is read aloud even if the words are the same. */
export const Outcome = ({ status }: { status: Answer }) => (
  <p role="status" className="outcome">
    {status.text && <span key={status.turn}>{status.text}</span>}
  </p>
);

/** Which pieces the pile still has room for, and what to say about the others. */
export function roomFor({ prey, pile }: PlayView, max: number) {
  const room = max - pile;
  const fits = ({ remainingPortions }: PreyItem) => remainingPortions <= room;
  let hint: string | undefined;
  if (room <= 0) hint = text('supply.full');
  else if (!prey.every(fits)) hint = text('supply.room', { portions: portionText(room) });
  return { fits, hint };
}

/** A button of one piece. Read aloud it also names the piece. */
export function PieceButton({
  action,
  item,
  disabledBy,
  onPress,
}: {
  action: string;
  item: PreyItem;
  /** Element that says why this is not possible. */
  disabledBy?: string | undefined;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={text('bag.actionOf', { action, thing: thingName(item.kind) })}
      aria-describedby={disabledBy}
      disabled={disabledBy !== undefined}
      onClick={onPress}
    >
      {action}
    </button>
  );
}

/** Pieces of prey with their age and what can be done with each. */
export function Pieces({
  prey,
  day,
  actions,
}: {
  prey: readonly PreyItem[];
  day: number;
  actions: (item: PreyItem) => ReactNode;
}) {
  return (
    <ul className="pieces">
      {prey.map((item) => {
        const isOld = calendarAt(item.spoilAtTick).day - day < 2;
        return (
          <li key={item.id}>
            <ThingPicture kind={item.kind} isOld={isOld} />
            <div className="piece">
              <h4>{thingName(item.kind)}</h4>
              <p className={isOld ? 'age old' : 'age'}>
                <span>{portionText(item.remainingPortions)}, </span>
                {isOld && <Icon name="clock" />}
                <span>{text(isOld ? 'bag.old' : 'bag.fresh')}</span>
              </p>
            </div>
            <div className="actions">{actions(item)}</div>
          </li>
        );
      })}
    </ul>
  );
}
