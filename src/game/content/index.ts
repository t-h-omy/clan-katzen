import type { ContentPack } from '../core/content.ts';
import { de } from './de.ts';
import { dialogs } from './dialogs.ts';
import { npcs, strangers } from './npcs.ts';
import { portals } from './portals.ts';
import { prey } from './prey.ts';
import { achievements, encounters, quests } from './quests.ts';
import { authored, zones } from './zones.ts';

export const content: ContentPack = {
  version: 1,
  zones,
  prey,
  npcs,
  strangers,
  quests,
  portals,
  pois: authored.flatMap(({ pois }) => pois),
  sockets: authored.flatMap(({ sockets }) => sockets),
  markers: authored.flatMap(({ markers }) => markers),
  herbSpots: authored.flatMap(({ herbSpots }) => herbSpots),
  spawns: authored.flatMap(({ spawns }) => spawns),
  encounters,
  achievements,
  dialogs,
  texts: de,
};
