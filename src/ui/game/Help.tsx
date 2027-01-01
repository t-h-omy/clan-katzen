import type { TextKey } from '../../game/content/de.ts';
import { text } from '../../game/content/de.ts';
import type { Bindings } from '../bindings.ts';
import { Panel } from './Panel.tsx';
import type { Play, PlayView } from './port.ts';
import { keysOf } from './tasks.ts';

/** First how it is done on this device, then what it is good for. */
const TOPICS: readonly { title: TextKey; keys?: TextKey; touch?: TextKey; more?: TextKey }[] = [
  { title: 'help.move', keys: 'help.move.keys', touch: 'help.move.touch' },
  { title: 'help.act', keys: 'help.act.keys', touch: 'help.act.touch', more: 'help.act.more' },
  {
    title: 'help.scent',
    keys: 'help.scent.keys',
    touch: 'help.scent.touch',
    more: 'help.scent.more',
  },
  {
    title: 'help.stalk',
    keys: 'help.stalk.keys',
    touch: 'help.stalk.touch',
    more: 'help.stalk.more',
  },
  { title: 'help.hunt', keys: 'help.hunt.keys', touch: 'help.hunt.touch', more: 'help.hunt.more' },
  { title: 'help.map', keys: 'help.map.keys', touch: 'help.map.touch', more: 'help.map.more' },
  {
    title: 'help.quests',
    keys: 'help.quests.keys',
    touch: 'help.quests.touch',
    more: 'help.quests.more',
  },
  { title: 'help.food', keys: 'help.food.keys', touch: 'help.food.touch', more: 'help.food.more' },
  { title: 'help.herbs', more: 'help.herbs.more' },
  { title: 'help.needs', more: 'help.needs.more' },
  { title: 'help.rest', more: 'help.rest.more' },
  { title: 'help.save', keys: 'help.save.keys', touch: 'help.save.touch', more: 'help.save.more' },
];

/** Everything that the lessons have shown, to look it up again at any time. */
export function HelpPanel({
  play,
  view,
  bindings,
}: {
  play: Play;
  view: PlayView;
  bindings: Bindings;
}) {
  const close = () => {
    play.close('help');
  };
  const names = { ...keysOf(bindings), cost: play.limits.jumpCost };
  return (
    <Panel
      title={text('help.title')}
      onClose={close}
      footer={
        <button type="button" onClick={close}>
          {text('panel.close')}
        </button>
      }
    >
      {TOPICS.map(({ title, keys, touch, more }) => {
        const how = view.touch ? touch : keys;
        return (
          <details key={title} name="help">
            <summary>{text(title)}</summary>
            {how && <p>{text(how, names)}</p>}
            {more && <p>{text(more, names)}</p>}
          </details>
        );
      })}
    </Panel>
  );
}
