import { memo } from 'react';
import { text } from '../../game/content/de.ts';
import { isNight } from '../../game/core/clock.ts';
import type { HudView } from '../../game/core/session.ts';
import { clockText } from '../time.ts';
import { Icon } from './icons.tsx';
import type { PlayView } from './port.ts';

/** Day and hour, the weather and where the wind blows. */
export const Clock = memo(function Clock({
  day,
  season,
  minuteOfDay,
  weather,
  isHeld,
  wind,
}: Pick<HudView, 'day' | 'season' | 'minuteOfDay' | 'weather'> &
  Pick<PlayView, 'isHeld' | 'wind'>) {
  return (
    <p className="hud-time">
      <span>{text('hud.day', { day })}</span>
      <span className="season">{text(`season.${season}`)}</span>
      <span>{clockText(minuteOfDay)}</span>
      {isHeld && (
        <span className="clock-held">
          <Icon name="pause" />
          <span className="spoken">{text('hud.clockHeld')}</span>
        </span>
      )}
      <span className="weather">
        <Icon name={weather === 'clear' && isNight(minuteOfDay) ? 'moon' : weather} />
        <span className="weather-word">{text(`weather.${weather}`)}</span>
      </span>
      <span className="wind">
        <span className="weather-word" aria-hidden="true">
          {text('hud.wind')}
        </span>
        <Icon name="wind" turn={wind} />
        <span className="spoken">
          {text('hud.windTo', { direction: text(`direction.${wind as 0}`) })}
        </span>
      </span>
    </p>
  );
});
