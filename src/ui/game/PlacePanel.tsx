import { text } from '../../game/content/de.ts';
import type { Id } from '../../game/core/ids.ts';
import { Panel } from './Panel.tsx';
import { placeOf } from './places.ts';
import type { Play } from './port.ts';
import { bestRest, firstRest, RestChoices } from './Rest.tsx';

/** What a place is, and at the own den the rests possible now. */
export function PlacePanel({ play, id }: { play: Play; id: Id }) {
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
