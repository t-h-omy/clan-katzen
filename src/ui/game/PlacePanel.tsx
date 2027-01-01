import { text } from '../../game/content/de.ts';
import { HEALER_DEN, PILE } from '../../game/core/content.ts';
import type { Id } from '../../game/core/ids.ts';
import { Panel } from './Panel.tsx';
import { placeOf } from './places.ts';
import type { Play, PlayView } from './port.ts';
import { bestRest, firstRest, RestChoices } from './Rest.tsx';
import { HealerPanel, PilePanel } from './Supply.tsx';

/** What a place is, and at the own den the rests possible now. */
function PlainPanel({ play, id }: { play: Play; id: Id }) {
  const place = placeOf(play.atlas, id);
  const choices = play.restOptions();
  const isDen = choices.place === id;
  const close = () => {
    play.close('place');
  };
  return (
    <Panel
      title={place.name}
      onClose={close}
      footer={
        <button
          type="button"
          // Enter must never start a rest that harms the cat.
          data-first-focus={isDen && firstRest(choices) !== bestRest(choices) ? '' : undefined}
          onClick={close}
        >
          {text('panel.close')}
        </button>
      }
    >
      <p>{place.about}</p>
      {isDen && <RestChoices play={play} choices={choices} />}
    </Panel>
  );
}

/** The cat goes back to the world to drink, because it has to keep still there for a moment. */
function WaterPanel({ play, id }: { play: Play; id: Id }) {
  const { name, about } = placeOf(play.atlas, id);
  const { drink: stamina } = play.limits;
  return (
    <Panel
      title={name}
      describedBy="water-effect"
      onClose={() => {
        play.close('place');
      }}
      footer={
        <>
          <button type="button" className="primary" data-first-focus="" onClick={play.drink}>
            {text('place.drink')}
          </button>
          <button
            type="button"
            onClick={() => {
              play.close('place');
            }}
          >
            {text('panel.close')}
          </button>
        </>
      }
    >
      <p>{about}</p>
      <p className="note" id="water-effect">
        {play.isWaterFresh() ? text('place.drink.text', { stamina }) : text('place.drink.later')}
      </p>
    </Panel>
  );
}

/** What the player can do at a place. */
export function PlacePanel({
  play,
  view,
  id,
  day,
}: {
  play: Play;
  view: PlayView;
  id: Id;
  day: number;
}) {
  if (id === PILE) return <PilePanel play={play} view={view} day={day} />;
  if (id === HEALER_DEN) return <HealerPanel play={play} view={view} />;
  if (placeOf(play.atlas, id).icon === 'water') return <WaterPanel play={play} id={id} />;
  return <PlainPanel play={play} id={id} />;
}
