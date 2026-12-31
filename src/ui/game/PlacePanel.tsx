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
  return <PlainPanel play={play} id={id} />;
}
