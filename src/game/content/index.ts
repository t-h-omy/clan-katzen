import type { ContentPack } from '../core/content.ts';
import { de } from './de.ts';
import { npcs } from './npcs.ts';
import { portals } from './portals.ts';
import { prey } from './prey.ts';
import { authored, zones } from './zones.ts';

export const content: ContentPack = {
  version: 1,
  zones,
  prey,
  npcs,
  quests: [],
  portals,
  pois: authored.flatMap(({ pois }) => pois),
  sockets: authored.flatMap(({ sockets }) => sockets),
  markers: authored.flatMap(({ markers }) => markers),
  herbSpots: authored.flatMap(({ herbSpots }) => herbSpots),
  spawns: authored.flatMap(({ spawns }) => spawns),
  encounters: [],
  dialogNodes: {},
  texts: de,
};
