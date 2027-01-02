import { memo } from 'react';
import { text } from '../../game/content/de.ts';
import { HEALER_DEN, PILE } from '../../game/core/content.ts';
import { aimOf } from '../aim.ts';
import type { Bindings } from '../bindings.ts';
import { catOf, isCat } from './cats.ts';
import { Icon } from './icons.tsx';
import { placeOf } from './places.ts';
import type { Play, PlayView } from './port.ts';
import { sameFor } from './same.ts';
import { isHerb, thingName } from './things.tsx';

/** Symbols of the scents, the same shapes as in the world. */
const SCENTS = { prey: 'dot', herb: 'leaf' } as const;
const SEEN = [
  ...(['target', 'thing', 'prey', 'herbs', 'quarry', 'jumpLock'] as const),
  ...(['scent', 'smells', 'touch', 'panel'] as const),
] as const;
type Seen = Pick<PlayView, (typeof SEEN)[number]>;

/** What the button of the current target does. */
function promptText(atlas: Play['atlas'], { target, thing, prey, herbs }: Seen): string {
  if (target && isCat(atlas, target)) return text('hud.talk', { name: catOf(atlas, target).name });
  if (thing) return text(isHerb(thing) ? 'hud.gather' : 'hud.take', { thing: thingName(thing) });
  if (target === PILE && prey.length > 0) return text('hud.deliver');
  if (target === HEALER_DEN && herbs.length > 0) return text('hud.deliverHerbs');
  return target ? text('hud.look', { place: placeOf(atlas, target).name }) : '';
}

/** What the cat smells, as long as it follows its nose. */
const Scents = ({ view: { scent, smells } }: { view: Seen }) => (
  <p role="status" className="scents">
    {scent === 'on' && (
      <>
        <Icon name="nose" />
        {smells.length === 0 && <span>{text('scent.none')}</span>}
        {smells.length > 0 && <span className="spoken">{text('scent.some')}</span>}
        {smells.map((kind) => (
          <span key={kind} className={`smell ${kind}`}>
            <Icon name={SCENTS[kind]} />
            {text(`scent.${kind}`)}
          </span>
        ))}
      </>
    )}
  </p>
);

/** Prey within a jump. Shows as well why the cat cannot jump now. */
function PouncePrompt({ play, view, label }: { play: Play; view: Seen; label: string }) {
  const { quarry, jumpLock } = view;
  if (!quarry) return null;
  const cost = play.limits.jumpCost;
  return (
    <button
      type="button"
      className="prompt"
      aria-disabled={jumpLock !== undefined}
      onClick={() => {
        play.press('click', 'act');
        play.release('click');
      }}
    >
      <kbd>{label}</kbd>
      <span>
        {jumpLock
          ? text(`note.${jumpLock}`, { cost })
          : quarry === 'ball'
            ? text('hud.pounceBall')
            : text('hud.pounce', { thing: thingName(quarry), cost })}
      </span>
    </button>
  );
}

/** What can be done right here, and what the nose finds. */
export const Prompts = memo(function Prompts({
  play,
  view,
  bindings,
}: {
  play: Play;
  view: Seen;
  bindings: Bindings;
}) {
  const { target, touch, panel } = view;
  return (
    <div className="prompts">
      <Scents view={view} />
      {!touch && <PouncePrompt play={play} view={view} label={bindings.act.label} />}
      {target && panel !== 'talk' && (
        <button
          type="button"
          className="prompt"
          data-aim={target}
          onClick={(event) => {
            play.use(aimOf(event) ?? target);
          }}
        >
          {!touch && <kbd>{bindings.interact.label}</kbd>}
          <span>{promptText(play.atlas, view)}</span>
        </button>
      )}
    </div>
  );
}, sameFor(SEEN));
