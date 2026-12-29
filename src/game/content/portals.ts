import type { PortalDef, Side } from '../core/content.ts';
import type { ZoneId } from '../core/state.ts';

type End = [zone: ZoneId, side: Side, offset: number];
const WIDTH = 4;

const pair = ([a, sideA, offsetA]: End, [b, sideB, offsetB]: End): PortalDef[] => {
  const [there, back] = [`${a}-${b}`, `${b}-${a}`];
  return [
    { id: there, zone: a, to: back, side: sideA, offset: offsetA, width: WIDTH },
    { id: back, zone: b, to: there, side: sideB, offset: offsetB, width: WIDTH },
  ];
};

/** GDD §3.1. Pine and Shadow lie north, Sand to River south, the rest between. */
export const portals: PortalDef[] = [
  pair(['camp', 'west', 22], ['sand', 'east', 22]),
  pair(['camp', 'north', 28], ['oak', 'south', 40]),
  pair(['camp', 'east', 18], ['creek', 'west', 36]),
  pair(['sand', 'north', 12], ['wind', 'south', 36]),
  pair(['sand', 'north', 46], ['oak', 'south', 10]),
  pair(['oak', 'west', 28], ['wind', 'east', 22]),
  pair(['oak', 'north', 44], ['pine', 'south', 22]),
  pair(['oak', 'south', 74], ['creek', 'north', 18]),
  pair(['oak', 'east', 28], ['clearing', 'west', 22]),
  pair(['creek', 'east', 30], ['river', 'west', 22]),
  pair(['creek', 'north', 56], ['clearing', 'south', 30]),
  pair(['pine', 'east', 26], ['shadow', 'west', 22]),
  pair(['pine', 'south', 56], ['clearing', 'north', 14]),
  pair(['shadow', 'south', 36], ['clearing', 'north', 44]),
].flat();
