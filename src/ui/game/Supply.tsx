import type { ReactNode } from 'react';
import { text } from '../../game/content/de.ts';
import { HEALER_DEN, PILE } from '../../game/core/content.ts';
import type { Id } from '../../game/core/ids.ts';
import { Outcome, PieceButton, Pieces, roomFor, useHands } from './food.tsx';
import { Panel } from './Panel.tsx';
import { placeOf } from './places.ts';
import type { Play, PlayView, Supply } from './port.ts';
import { portionText } from './things.tsx';

/** Says why the main action is not possible. */
const FOOT_NOTE = 'supply-note';
/** Says why some pieces have to stay in the bag. */
const ROOM_NOTE = 'supply-room';

/** A place that takes what the cat carries. The way to hand it in always stays in sight. */
function DeliveryPanel({
  play,
  place,
  action,
  refusal,
  status,
  onDeliver,
  children,
}: {
  play: Play;
  place: Id;
  action: string;
  refusal: string | undefined;
  status: ReturnType<typeof useHands>['status'];
  onDeliver: () => void;
  children: ReactNode;
}) {
  const { name, about } = placeOf(play.atlas, place);
  const close = () => {
    play.close('place');
  };
  return (
    <Panel
      title={name}
      onClose={close}
      footer={
        <>
          <Outcome status={status} />
          {refusal && (
            <p className="note" id={FOOT_NOTE}>
              {refusal}
            </p>
          )}
          <button
            type="button"
            className={refusal ? undefined : 'primary'}
            data-first-focus={refusal ? undefined : ''}
            disabled={refusal !== undefined}
            aria-describedby={refusal && FOOT_NOTE}
            onClick={onDeliver}
          >
            {action}
          </button>
          {/* Enter must never start a meal by accident. */}
          <button type="button" data-first-focus="" onClick={close}>
            {text('panel.close')}
          </button>
        </>
      }
    >
      <p>{about}</p>
      {children}
    </Panel>
  );
}

const mealName = ({ day, meal }: Supply['forecast'], today: number) => {
  if (day > today) return text('supply.noonTomorrow');
  return text(meal === 'noon' ? 'supply.noonToday' : 'supply.eveningToday');
};
/** What the next common meal may bring. */
function outlook(forecast: Supply['forecast'], today: number): string {
  const { stock, coming, hungry } = forecast;
  const meal = mealName(forecast, today);
  if (hungry === 0) return text('supply.allFed', { meal });
  const cats = hungry === 1 ? text('count.cat') : text('count.cats', { count: hungry });
  return [
    text('supply.forecast', { meal, portions: portionText(stock), cats }),
    coming > 0 ? text('supply.coming', { portions: portionText(coming) }) : '',
    remainder(stock - hungry),
  ]
    .filter(Boolean)
    .join(' ');
}
function remainder(left: number): string {
  if (left === 0) return text('supply.leftNone');
  const portions = portionText(Math.abs(left));
  if (left < 0) return text(left === -1 ? 'supply.missingOne' : 'supply.missing', { portions });
  return text(left === 1 ? 'supply.leftOne' : 'supply.left', { portions });
}

export function PilePanel({ play, view, day }: { play: Play; view: PlayView; day: number }) {
  const { status, eat, deposit, question } = useHands(play);
  const { oldest, fed, cats, forecast } = play.supply();
  const { prey, pile, lead } = view;
  const { fits, hint } = roomFor(view, play.limits.pile);
  let refusal: string | undefined;
  if (prey.length === 0) {
    refusal = text('bag.noPrey');
    // A lesson that waits for some also shows the way.
    if (lead?.prey) refusal += ` ${text('supply.follow')}`;
  } else if (!prey.some(fits)) refusal = hint;
  return (
    <DeliveryPanel
      play={play}
      place={PILE}
      action={text('supply.depositAll')}
      refusal={refusal}
      status={status}
      onDeliver={() => {
        deposit(prey.map(({ id }) => id));
      }}
    >
      <p className="facts">
        <span className="stock">
          {text('supply.stock', {
            portions: portionText(pile),
            state: text(`pile.${view.pileState}`),
          })}
        </span>
        <span>{text('supply.fed', { fed, cats })}</span>
      </p>
      <p className="note">{outlook(forecast, day)}</p>
      {forecast.emergency && <p className="notice">{text('supply.emergency')}</p>}
      {oldest === undefined ? (
        <p>{text('supply.empty')}</p>
      ) : (
        <div>
          <button
            type="button"
            onClick={() => {
              eat(oldest, 'pile');
            }}
          >
            {text('bag.eat')}
          </button>
        </div>
      )}
      {prey.length > 1 && (
        <>
          <h3>{text('supply.single')}</h3>
          {/* If nothing fits, the foot says so. */}
          {hint && !refusal && (
            <p className="note" id={ROOM_NOTE}>
              {hint}
            </p>
          )}
          <Pieces
            prey={prey}
            day={day}
            actions={(item) => (
              <PieceButton
                action={text('bag.deliver')}
                item={item}
                disabledBy={fits(item) ? undefined : refusal ? FOOT_NOTE : ROOM_NOTE}
                onPress={() => {
                  deposit([item.id]);
                }}
              />
            )}
          />
        </>
      )}
      {question}
    </DeliveryPanel>
  );
}

/** Herbs for the clan. The ration is the last way out of hunger. */
export function HealerPanel({ play, view }: { play: Play; view: PlayView }) {
  const { status, handle } = useHands(play);
  const { herbs: stock, ration } = play.supply();
  const { stock: max, rationDays: days } = play.limits;
  const { herbs } = view;
  let refusal: string | undefined;
  if (herbs.length === 0) refusal = text('bag.noHerbs');
  else if (stock >= max) refusal = text('healer.full');
  return (
    <DeliveryPanel
      play={play}
      place={HEALER_DEN}
      action={text('hud.deliverHerbs')}
      refusal={refusal}
      status={status}
      onDeliver={() => {
        handle({ type: 'DeliverHerb', items: herbs.map(({ id }) => id) }, () => {
          const left = play.view().herbs.length;
          const told = text('healer.delivered', { count: herbs.length - left });
          return left > 0 ? `${told} ${text('bag.stays')}` : told;
        });
      }}
    >
      <p className="stock">{text('healer.stock', { count: stock, max })}</p>
      {ration.ok ? (
        <>
          <p id="ration-hint">{text('healer.rationHint', { days })}</p>
          <div>
            <button
              type="button"
              aria-describedby="ration-hint"
              onClick={() => {
                handle({ type: 'TakeRation' }, () =>
                  text('healer.rationTaken', { hunger: play.vitals().hunger }),
                );
              }}
            >
              {text('healer.ration')}
            </button>
          </div>
        </>
      ) : (
        ration.reason !== 'tooFar' && (
          <p className="note">{text(`healer.${ration.reason}`, { days })}</p>
        )
      )}
    </DeliveryPanel>
  );
}
