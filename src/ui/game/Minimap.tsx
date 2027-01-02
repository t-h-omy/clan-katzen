import { memo, useEffect, useRef } from 'react';
import type { Atlas, PlayView } from './port.ts';
import { sameFor } from './same.ts';
import { IN_MEMORY, zonePicture } from './terrain.ts';

const REACH = 12;
const TILE = 4;
const SIZE = (REACH * 2 + 1) * TILE;
const SEEN = ['zone', 'x', 'y', 'facing', 'discoveries', 'waypoint'] as const;

/** The surroundings of the cat. Decoration of the button that opens the map. */
export const Minimap = memo(function Minimap({
  atlas,
  view,
}: {
  atlas: Atlas;
  view: Pick<PlayView, (typeof SEEN)[number]>;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { zone, x, y, facing, discoveries, waypoint } = view;
  // All of them while the game begins. Whoever enters a zone has enough other work to do.
  useEffect(() => {
    atlas.zones.forEach(zonePicture);
  }, [atlas]);
  useEffect(() => {
    const context = ref.current?.getContext('2d', IN_MEMORY);
    const def = atlas.zones.find(({ id }) => id === zone);
    if (!context || !def) return;
    const [left, top] = [x - REACH, y - REACH];
    const at = (tile: number, start: number) => (tile - start) * TILE;
    context.imageSmoothingEnabled = false;
    context.fillStyle = '#17241e';
    context.fillRect(0, 0, SIZE, SIZE);
    context.drawImage(
      zonePicture(def),
      at(0, left),
      at(0, top),
      def.width * TILE,
      def.height * TILE,
    );
    if (def.foreign) {
      const { foreign } = def;
      context.strokeStyle = '#ffb4a2';
      context.lineWidth = 2;
      context.setLineDash([6, 3]);
      context.strokeRect(
        at(foreign.x, left),
        at(foreign.y, top),
        foreign.width * TILE,
        foreign.height * TILE,
      );
      context.setLineDash([]);
    }
    for (const portal of atlas.portals) {
      if (portal.zone !== zone) continue;
      const isUpright = portal.side === 'west' || portal.side === 'east';
      const far =
        portal.side === 'east' ? def.width - 1 : portal.side === 'south' ? def.height - 1 : 0;
      context.fillStyle = '#ffd56b';
      context.fillRect(
        at(isUpright ? far : portal.offset, left),
        at(isUpright ? portal.offset : far, top),
        (isUpright ? 1 : portal.width) * TILE,
        (isUpright ? portal.width : 1) * TILE,
      );
    }
    for (const poi of atlas.pois) {
      if (poi.zone !== zone || !discoveries.includes(poi.id)) continue;
      context.fillStyle = '#17241e';
      context.fillRect(at(poi.x, left) - 4, at(poi.y, top) - 4, 8, 8);
      context.fillStyle = '#fff4dc';
      context.fillRect(at(poi.x, left) - 2, at(poi.y, top) - 2, 4, 4);
    }
    if (waypoint) {
      // Beyond the edge it still shows the direction.
      const inside = (at: number) => Math.min(SIZE - 7, Math.max(7, at));
      context.beginPath();
      context.arc(inside(at(waypoint.x, left)), inside(at(waypoint.y, top)), 4.5, 0, Math.PI * 2);
      context.strokeStyle = '#17241e';
      context.lineWidth = 5;
      context.stroke();
      context.strokeStyle = '#ffd56b';
      context.lineWidth = 2.5;
      context.stroke();
    }
    context.save();
    context.translate(SIZE / 2, SIZE / 2);
    context.rotate((facing * Math.PI) / 4);
    context.beginPath();
    context.moveTo(0, -7);
    context.lineTo(5, 6);
    context.lineTo(-5, 6);
    context.closePath();
    context.fillStyle = '#fff4dc';
    context.fill();
    context.strokeStyle = '#17241e';
    context.lineWidth = 2;
    context.stroke();
    context.restore();
  }, [atlas, zone, x, y, facing, discoveries, waypoint]);
  return <canvas ref={ref} className="minimap" width={SIZE} height={SIZE} aria-hidden="true" />;
}, sameFor(SEEN));
