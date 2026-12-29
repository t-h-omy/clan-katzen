import type { ContentPack } from '../core/content.ts';
import { de } from './de.ts';
import { prey } from './prey.ts';
import { zones } from './zones.ts';

export const content: ContentPack = {
  version: 1,
  zones,
  prey,
  npcs: [],
  quests: [],
  sockets: [],
  markers: [],
  encounters: [],
  dialogNodes: {},
  texts: de,
};
