import { text } from '../../game/content/de.ts';
import { portionsOf } from '../../game/core/ledger.ts';
import { Outcome, PieceButton, Pieces, roomFor, useHands } from './food.tsx';
import { Panel } from './Panel.tsx';
import type { Play, PlayView } from './port.ts';
import { portionText, thingName, ThingPicture } from './things.tsx';

/** Prey and herbs that the cat carries. Everything here happens between two steps. */
export function BagPanel({ play, view, day }: { play: Play; view: PlayView; day: number }) {
  const { status, handle, eat, deposit, question } = useHands(play);
  const { prey, herbs } = view;
  const { limits } = play;
  const isInCamp = view.zone === 'camp';
  const { atPile } = play.supply();
  const { fits, hint } = roomFor(view, limits.pile);
  const refusal = atPile ? hint : text('bag.tooFar');
  const close = () => {
    play.close('bag');
  };
  return (
    <Panel
      title={text('bag.title')}
      onClose={close}
      footer={
        <>
          <Outcome status={status} />
          <button type="button" data-first-focus="" onClick={close}>
            {text('panel.close')}
          </button>
        </>
      }
    >
      <div className="facts">
        <h3>{text('bag.prey')}</h3>
        <p>
          {prey.length > 0
            ? text('bag.pieces', {
                count: prey.length,
                max: limits.prey,
                portions: portionText(portionsOf(prey)),
              })
            : text('bag.noPrey')}
        </p>
      </div>
      {prey.length > 0 ? (
        <>
          {isInCamp && refusal && (
            <p className="note" id="bag-refusal">
              {refusal}
            </p>
          )}
          <Pieces
            prey={prey}
            day={day}
            actions={(item) => (
              <>
                <PieceButton
                  action={text('bag.eat')}
                  item={item}
                  onPress={() => {
                    eat(item.id, 'bag');
                  }}
                />
                <PieceButton
                  action={text('bag.drop')}
                  item={item}
                  onPress={() => {
                    handle({ type: 'Drop', item: item.id }, () =>
                      text('bag.dropped', {
                        thing: thingName(item.kind),
                        count: play.view().prey.length,
                        max: limits.prey,
                      }),
                    );
                  }}
                />
                {isInCamp && (
                  <PieceButton
                    action={text('bag.deliver')}
                    item={item}
                    disabledBy={atPile && fits(item) ? undefined : 'bag-refusal'}
                    onPress={() => {
                      deposit([item.id]);
                    }}
                  />
                )}
              </>
            )}
          />
        </>
      ) : (
        <p className="note">{text('bag.preyHint', { max: limits.prey })}</p>
      )}

      <div className="facts">
        <h3>{text('bag.herbs')}</h3>
        <p>
          {herbs.length > 0
            ? text('bag.bundles', { count: herbs.length, max: limits.herbs })
            : text('bag.noHerbs')}
        </p>
      </div>
      {herbs.length > 0 && (
        <>
          <ul className="bundles">
            {herbs.map(({ id, kind }) => (
              <li key={id}>
                <ThingPicture kind={kind} />
                {thingName(kind)}
              </li>
            ))}
          </ul>
          <p className="note">{text('bag.herbHint')}</p>
        </>
      )}
      {question}
    </Panel>
  );
}
