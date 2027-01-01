import type { Habit, NpcDef, StrangerDef } from '../core/content.ts';
import { DEFAULT_APPEARANCE } from '../core/creator.ts';
import type { Id } from '../core/ids.ts';
import type { Appearance, Role } from '../core/state.ts';

type Eyes = Appearance['leftEye'];
/** Everything not named is short, solid and of standard build. */
const look = (
  baseColor: Appearance['baseColor'],
  eyes: Eyes,
  more: Partial<Appearance> = {},
): Appearance => ({
  ...DEFAULT_APPEARANCE,
  baseColor,
  leftEye: eyes,
  rightEye: eyes,
  ...more,
});

const cat = (
  id: Id,
  role: Role,
  nest: Id,
  [post, habit]: [Id, Habit],
  appearance: Appearance,
  ...mentorOf: Id[]
): NpcDef => ({
  id,
  nameKey: `npc.${id}`,
  roleKey: `npc.${id}.role`,
  role,
  clan: 'thunder',
  look: appearance,
  mentorOf,
  nest,
  post,
  habit,
  ...(SEATS[id] !== undefined && { seat: SEATS[id] }),
});

/** Who comes to the high rock when somebody gets a name. */
const SEATS: Partial<Record<Id, Id>> = {
  leader: 'campSpeaker',
  deputy: 'campMeeting1',
  birch: 'campMeeting2',
  healer: 'campMeeting3',
  apprentice1: 'campMeeting4',
  apprentice2: 'campMeeting5',
};

/** GDD section 10.1. The player sleeps in the third nest of the apprentice den. */
export const npcs: NpcDef[] = [
  cat(
    'leader',
    'leader',
    'sleepLeader',
    ['postLeader', 'sit'],
    look('silver', 'green', {
      pattern: 'tabby',
      patternColor: 'gray',
      furLength: 'long',
      tail: 'bushy',
      whiteMarkings: 'chest',
    }),
  ),
  cat(
    'deputy',
    'deputy',
    'sleepWarrior1',
    ['gateWatch', 'idle'],
    look('brown', 'amber', { body: 'stocky', ears: 'rounded' }),
  ),
  cat(
    'healer',
    'healer',
    'sleepHealer',
    ['postHealer', 'sit'],
    look('cream', 'green', { furLength: 'long', whiteMarkings: 'muzzle' }),
  ),
  cat(
    'birch',
    'warrior',
    'sleepWarrior2',
    ['campRest2', 'sit'],
    look('white', 'blue', { pattern: 'patched', patternColor: 'gray', body: 'slim' }),
    'player',
  ),
  cat(
    'reed',
    'warrior',
    'sleepWarrior3',
    ['campRest3', 'idle'],
    look('black', 'yellow', { body: 'slim' }),
  ),
  cat(
    'amber',
    'warrior',
    'sleepWarrior4',
    ['postAmber', 'groom'],
    look('ginger', 'amber', { pattern: 'tabby', patternColor: 'cream' }),
  ),
  cat(
    'fern',
    'warrior',
    'sleepWarrior5',
    ['postFern', 'sit'],
    look('brown', 'green', { pattern: 'tabby', patternColor: 'gray', tail: 'bushy' }),
    'apprentice1',
  ),
  cat(
    'ash',
    'warrior',
    'sleepWarrior6',
    ['postAsh', 'idle'],
    look('gray', 'blue', { pattern: 'tabby', patternColor: 'black' }),
    'apprentice2',
  ),
  cat(
    'thorn',
    'warrior',
    'sleepWarrior7',
    ['postThorn', 'idle'],
    look('black', 'green', { pattern: 'tabby', patternColor: 'ginger', furLength: 'long' }),
  ),
  cat(
    'apprentice1',
    'apprentice',
    'sleepApprentice1',
    ['postHazel', 'idle'],
    look('cream', 'amber', { pattern: 'tabby', patternColor: 'brown', body: 'slim' }),
  ),
  cat(
    'apprentice2',
    'apprentice',
    'sleepApprentice2',
    ['postRain', 'idle'],
    look('gray', 'blue', { pattern: 'bicolor', patternColor: 'white', body: 'slim' }),
  ),
  cat(
    'queen',
    'queen',
    'sleepNursery1',
    ['postQueen', 'sit'],
    look('ginger', 'green', {
      pattern: 'tabby',
      patternColor: 'brown',
      furLength: 'long',
      body: 'stocky',
      tail: 'bushy',
    }),
  ),
  cat(
    'kit1',
    'kit',
    'sleepNursery2',
    ['postPebble', 'idle'],
    look('gray', 'blue', { pattern: 'patched', patternColor: 'white', tail: 'short' }),
  ),
  cat(
    'kit2',
    'kit',
    'sleepNursery3',
    ['postFlake', 'sit'],
    look('white', 'amber', { furLength: 'long', tail: 'short' }),
  ),
  cat(
    'elder1',
    'elder',
    'sleepElder1',
    ['postRoot', 'sit'],
    look('brown', 'yellow', { pattern: 'spotted', patternColor: 'cream', ears: 'rounded' }),
  ),
  cat(
    'elder2',
    'elder',
    'sleepElder2',
    ['postLinden', 'sleep'],
    look('cream', 'green', { body: 'stocky', whiteMarkings: 'chestAndPaws' }),
  ),
];

/** GDD §10.2. Each package adds those that it brings into the game. */
export const strangers: StrangerDef[] = [
  {
    id: 'windWarrior2',
    nameKey: 'npc.windWarrior2',
    roleKey: 'npc.windWarrior2.role',
    role: 'warrior',
    clan: 'wind',
    look: look('white', 'yellow', { body: 'slim' }),
  },
];
