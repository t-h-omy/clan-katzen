import type { NpcDef } from '../core/content.ts';
import type { Id } from '../core/ids.ts';
import type { Role } from '../core/state.ts';

const cat = (id: Id, role: Role, nest: Id, ...mentorOf: Id[]): NpcDef => ({
  id,
  nameKey: `npc.${id}`,
  role,
  clan: 'thunder',
  mentorOf,
  nest,
});

/** GDD section 10.1. The player sleeps in the third nest of the apprentice den. */
export const npcs: NpcDef[] = [
  cat('leader', 'leader', 'sleepLeader'),
  cat('deputy', 'deputy', 'sleepWarrior1'),
  cat('healer', 'healer', 'sleepHealer'),
  cat('birch', 'warrior', 'sleepWarrior2', 'player'),
  cat('reed', 'warrior', 'sleepWarrior3'),
  cat('amber', 'warrior', 'sleepWarrior4'),
  cat('fern', 'warrior', 'sleepWarrior5', 'apprentice1'),
  cat('ash', 'warrior', 'sleepWarrior6', 'apprentice2'),
  cat('thorn', 'warrior', 'sleepWarrior7'),
  cat('apprentice1', 'apprentice', 'sleepApprentice1'),
  cat('apprentice2', 'apprentice', 'sleepApprentice2'),
  cat('queen', 'queen', 'sleepNursery1'),
  cat('kit1', 'kit', 'sleepNursery2'),
  cat('kit2', 'kit', 'sleepNursery3'),
  cat('elder1', 'elder', 'sleepElder1'),
  cat('elder2', 'elder', 'sleepElder2'),
];
