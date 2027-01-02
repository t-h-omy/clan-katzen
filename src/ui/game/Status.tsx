import { memo } from 'react';
import { text } from '../../game/content/de.ts';
import type { HudView } from '../../game/core/session.ts';
import { Portrait } from '../cat.tsx';
import { Bar } from './Bar.tsx';
import type { IconName } from './icons.tsx';
import { Icon } from './icons.tsx';
import type { Play, PlayView } from './port.ts';
import { sameFor } from './same.ts';

const VITALS = [
  ['hp', 'heart'],
  ['stamina', 'bolt'],
  ['hunger', 'prey'],
  ['energy', 'moon'],
] as const;
type Vital = (typeof VITALS)[number][0];
const SEEN = ['maxStamina', 'prey', 'pile', 'pileState', 'known'] as const;

const Meter = memo(function Meter({
  vital,
  icon,
  value,
  max,
}: {
  vital: Vital;
  icon: IconName;
  value: number;
  max: number;
}) {
  const isLow = (vital === 'hunger' && value <= 30) || (vital === 'energy' && value <= 20);
  return (
    <div
      className={`vital ${vital}`}
      role="meter"
      aria-label={text(`hud.${vital}`)}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={`${text('hud.value', { value, max })}${isLow ? ` · ${text('hud.low')}` : ''}`}
    >
      <Icon name={icon} />
      <span className="long">{text(`hud.${vital}`)}</span>
      <span className="short">{text(`hud.${vital}.short`)}</span>
      <span className="value">
        {value}
        {isLow && <span aria-hidden="true"> !</span>}
      </span>
      <Bar share={value / max} />
    </div>
  );
});

/** Who the player is. Later as well how the cat feels and what there is to eat. */
export const Status = memo(function Status({
  play,
  view,
  name,
  ...vitals
}: {
  play: Play;
  view: Pick<PlayView, (typeof SEEN)[number]>;
} & Pick<HudView, Vital | 'name'>) {
  return (
    <section className="hud-status" aria-label={text('hud.status')}>
      <div className="hud-name">
        <Portrait look={play.look} />
        <h1>{name}</h1>
      </div>
      {view.known.includes('needs') && (
        <div className="vitals">
          {VITALS.map(([vital, icon]) => (
            <Meter
              key={vital}
              vital={vital}
              icon={icon}
              value={vitals[vital]}
              max={vital === 'stamina' ? view.maxStamina : 100}
            />
          ))}
        </div>
      )}
      {view.known.includes('clan') && (
        <p className="supply">
          <span>{text('hud.bag', { count: view.prey.length, max: play.limits.prey })}</span>
          <span>
            {text('hud.pile', { count: view.pile, state: text(`pile.${view.pileState}`) })}
          </span>
        </p>
      )}
    </section>
  );
}, sameFor(SEEN));
