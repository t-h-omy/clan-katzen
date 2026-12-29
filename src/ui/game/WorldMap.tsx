import { useEffect, useMemo, useRef, useState } from 'react';
import { text } from '../../game/content/de.ts';
import type { PortalDef, ZoneDef } from '../../game/core/content.ts';
import type { Vec2, ZoneId } from '../../game/core/state.ts';
import { Panel } from './Panel.tsx';
import { goalName, knownZones, placeOf, zoneName } from './places.ts';
import type { Atlas, Goal, Play, PlayView } from './port.ts';
import { zonePicture } from './terrain.ts';

/** Column and row of every zone, so that neighbors lie as their passages point. */
const CELLS: Record<ZoneId, readonly [column: number, row: number]> = {
  pine: [1, 0],
  shadow: [2, 0],
  wind: [0, 1],
  oak: [1, 1],
  clearing: [2, 1],
  sand: [0, 2],
  camp: [1, 2],
  creek: [2, 2],
  river: [3, 2],
};
/** Map units per tile and per cell. One unit is a pixel at normal scale. */
const TILE = 1.75;
const CELL = { width: 208, height: 168 };
const LABEL = 28;
const PICTURE = { width: CELL.width * 4, height: CELL.height * 3 };

const cornerOf = ({ id, width, height }: ZoneDef): Vec2 => {
  const [column, row] = CELLS[id];
  return {
    x: column * CELL.width + (CELL.width - width * TILE) / 2,
    y: row * CELL.height + LABEL + (CELL.height - LABEL - height * TILE) / 2,
  };
};

function Picture({ atlas, view }: { atlas: Atlas; view: PlayView }) {
  const scroller = useRef<HTMLDivElement>(null);
  const { zone: here, zones, way, goal } = view;
  const known = useMemo(() => knownZones(atlas, zones), [atlas, zones]);
  const pictures = useMemo(
    () =>
      Object.fromEntries(
        atlas.zones
          .filter(({ id }) => zones[id].visited)
          .map((zone) => [zone.id, zonePicture(zone).toDataURL()]),
      ) as Partial<Record<ZoneId, string>>,
    [atlas, zones],
  );
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const [column, row] = CELLS[here];
    box.scrollTo(
      ((column + 0.5) / 4) * box.scrollWidth - box.clientWidth / 2,
      ((row + 0.5) / 3) * box.scrollHeight - box.clientHeight / 2,
    );
  }, [here]);

  const locate = (zone: ZoneId, { x, y }: Vec2): Vec2 => {
    const def = atlas.zones.find(({ id }) => id === zone);
    const corner = def ? cornerOf(def) : { x: 0, y: 0 };
    return { x: corner.x + x * TILE, y: corner.y + y * TILE };
  };
  const exit = ({ zone, side, offset, width }: PortalDef): Vec2 => {
    const def = atlas.zones.find(({ id }) => id === zone);
    const middle = offset + width / 2;
    if (side === 'north') return locate(zone, { x: middle, y: 0 });
    if (side === 'south') return locate(zone, { x: middle, y: def?.height ?? 0 });
    if (side === 'west') return locate(zone, { x: 0, y: middle });
    return locate(zone, { x: def?.width ?? 0, y: middle });
  };
  const partner = ({ to }: PortalDef) => atlas.portals.find(({ id }) => id === to);

  const cat = locate(here, view);
  const trail = way.flatMap((id) => {
    const portal = atlas.portals.find((entry) => entry.id === id);
    const landing = portal && partner(portal);
    return portal && landing ? [exit(portal), exit(landing)] : [];
  });
  const end = goal?.place && placeOf(atlas, goal.place);
  const route = goal ? [cat, ...trail, ...(end ? [locate(end.zone, end)] : [])] : [];

  return (
    <div
      className="map-scroller"
      ref={scroller}
      tabIndex={0}
      role="group"
      aria-label={text('map.picture')}
    >
      <svg
        className="map-picture"
        viewBox={`0 0 ${String(PICTURE.width)} ${String(PICTURE.height)}`}
        aria-hidden="true"
      >
        {atlas.portals.map((portal) => {
          const landing = partner(portal);
          const isShown = zones[portal.zone].visited || (landing && zones[landing.zone].visited);
          if (!landing || portal.id > landing.id || !isShown) return null;
          const [from, to] = [exit(portal), exit(landing)];
          return (
            <g key={portal.id} className="map-passage">
              <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
              <circle cx={from.x} cy={from.y} r="4" />
              <circle cx={to.x} cy={to.y} r="4" />
            </g>
          );
        })}
        {atlas.zones.map((zone) => {
          const { x, y } = cornerOf(zone);
          const { id, foreign } = zone;
          const size = { width: zone.width * TILE, height: zone.height * TILE };
          const [column] = CELLS[id];
          return (
            <g key={id} className={id === here ? 'map-zone here' : 'map-zone'}>
              {pictures[id] && <image href={pictures[id]} x={x} y={y} {...size} />}
              <rect x={x} y={y} {...size} className={pictures[id] ? 'seen' : 'unseen'} />
              {foreign && known.has(id) && (
                <rect
                  className="map-border"
                  x={x + foreign.x * TILE}
                  y={y + foreign.y * TILE}
                  width={foreign.width * TILE}
                  height={foreign.height * TILE}
                />
              )}
              <text x={(column + 0.5) * CELL.width} y={y - 8}>
                {known.has(id) ? zoneName(id) : text('map.unknown')}
              </text>
            </g>
          );
        })}
        {atlas.pois
          .filter(({ id }) => view.discoveries.includes(id))
          .map((poi) => {
            const { x, y } = locate(poi.zone, poi);
            return <circle key={poi.id} className="map-place" cx={x} cy={y} r="4" />;
          })}
        {route.length > 1 && (
          <polyline
            className="map-way"
            points={route.map(({ x, y }) => `${String(x)},${String(y)}`).join(' ')}
          />
        )}
        <path
          className="map-cat"
          d="M0-10 7 8-7 8z"
          transform={`translate(${String(cat.x)} ${String(cat.y)}) rotate(${String(view.facing * 45)})`}
        />
      </svg>
    </div>
  );
}

const LEGEND = ['cat', 'place', 'passage', 'border', 'way'] as const;

export function WorldMap({ play, view }: { play: Play; view: PlayView }) {
  const { atlas } = play;
  const [message, setMessage] = useState('');
  const { goal, zones, zone: here } = view;
  const known = knownZones(atlas, zones);
  const close = () => {
    play.close('map');
  };

  const destination = (to: Goal) => {
    const name = goalName(atlas, to);
    const isSet = goal?.zone === to.zone && goal.place === to.place;
    return (
      <button
        type="button"
        aria-pressed={isSet}
        aria-label={isSet ? `${text('map.end')}: ${name}` : text('map.showTo', { place: name })}
        onClick={() => {
          if (isSet) {
            play.setGoal(undefined);
            setMessage('');
          } else setMessage(text(play.setGoal(to) ? 'map.set' : 'map.noWay', { place: name }));
        }}
      >
        {isSet ? text('map.end') : text('map.show')}
      </button>
    );
  };

  return (
    <Panel
      title={text('map.title')}
      wide
      onClose={close}
      footer={
        <button type="button" onClick={close}>
          {text('panel.close')}
        </button>
      }
    >
      <Picture atlas={atlas} view={view} />
      <ul className="map-legend" aria-label={text('map.legend')}>
        {LEGEND.map((entry) => (
          <li key={entry}>
            <span className={`mark ${entry}`} aria-hidden="true" />
            {text(`map.legend.${entry}`)}
          </li>
        ))}
      </ul>
      <h3>{text('map.destinations')}</h3>
      <p role="status" className="message">
        {message}
      </p>
      <ul className="destinations">
        {atlas.zones
          .filter(({ id }) => known.has(id))
          .map(({ id, edges }) => (
            <li key={id}>
              <div className="destination">
                <h4>{zoneName(id)}</h4>
                {id === here && <span className="note">{text('map.here')}</span>}
                {id !== here && !play.isOpen(id) && (
                  <span className="note">{text('map.locked')}</span>
                )}
                {id !== here && play.isOpen(id) && destination({ zone: id })}
              </div>
              {zones[id].visited && (
                <p className="note">
                  {text('map.exits', { zones: edges.map(zoneName).join(', ') })}
                </p>
              )}
              <ul>
                {atlas.pois
                  .filter((poi) => poi.zone === id && view.discoveries.includes(poi.id))
                  .map((poi) => (
                    <li key={poi.id} className="destination">
                      <span>{placeOf(atlas, poi.id).name}</span>
                      {play.isOpen(id) && destination({ zone: id, place: poi.id })}
                    </li>
                  ))}
              </ul>
            </li>
          ))}
      </ul>
      {known.size < atlas.zones.length && (
        <p className="note">
          {text('map.unknownCount', { count: atlas.zones.length - known.size })}
        </p>
      )}
    </Panel>
  );
}
