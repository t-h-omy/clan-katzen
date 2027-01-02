import type { TextKey } from '../../game/content/de.ts';
import type { ModalCommand, RestMode } from '../../game/core/commands.ts';
import type { ContentPack, Feature } from '../../game/core/content.ts';
import type { Id } from '../../game/core/ids.ts';
import type { HudView } from '../../game/core/session.ts';
import type { Cover } from '../../game/core/stage.ts';
import type {
  Appearance,
  DailyReport,
  GameplaySettings,
  GameState,
  Herb,
  HerbItem,
  MapTarget,
  PreyItem,
  PreyKind,
  Rank,
  Vec2,
  ZoneId,
} from '../../game/core/state.ts';
import type { Visits } from '../../game/core/tracking.ts';
import type { Action } from '../bindings.ts';
import type { Problem } from '../ports.ts';

/** What the game screen needs from the running game. */

export type Panel =
  | 'pause'
  | 'settings'
  | 'aids'
  | 'help'
  | 'report'
  | 'map'
  | 'bag'
  | 'quests'
  | 'place'
  | 'rest'
  | 'talk'
  | 'coach';
/** Panels whose own key closes them again. */
export const TOGGLED: readonly Panel[] = ['map', 'bag', 'quests'];
export type Atlas = Pick<
  ContentPack,
  'zones' | 'portals' | 'pois' | 'npcs' | 'quests' | 'achievements'
>;
export type Goal = MapTarget;
/** Where the arrow leads: to the player's own mark, or else to the next aim of the quest. */
export interface Lead extends Goal {
  /** A cat instead of a place, or prey to catch or to pick up again, or the ball of moss. */
  npc?: Id;
  prey?: Quarry;
  /** Where that is. */
  pos?: Vec2;
}

/** What a cat jumps at. */
export type Quarry = PreyKind | 'ball';

export interface TalkOption {
  id: Id;
  label: TextKey;
  /** Why this answer is not possible now. */
  lock: TextKey | undefined;
}
/** One page of a talk. */
export interface TalkPage {
  kind: 'page';
  /** Rises with every page, so that one press never turns two. */
  turn: number;
  /** Whom the player has spoken to, and who speaks now. */
  npc: Id;
  speaker: Id;
  /** Text key. */
  text: string;
  /** Counted over everything that follows without a question. */
  page: number;
  pages: number;
  /** Shows the name that the cat has just been given. */
  card: 'name' | undefined;
  /** Answers to the question, once everything before it has been said. */
  options: readonly TalkOption[];
  /** Whether the player could share a meal with this cat now. */
  meal: 'possible' | 'over' | undefined;
  /** What this everyday talk has changed. */
  bond: number;
  reputation: number;
}
/** After the report of a quest. The game goes on once the save is written. */
export interface TalkEnd {
  kind: 'end';
  turn: number;
  speaker: Id;
  quest: Id;
}
export type Talk = TalkPage | TalkEnd;

/** What a rest would bring now, or why it is not possible. */
export type RestAnswer =
  | { ok: false; reason: 'unsafe' | 'tooEarly' | 'lesson' }
  | {
      ok: true;
      /** Time of waking up. */
      day: number;
      minuteOfDay: number;
      /** On waking up, rounded as in the HUD. */
      energy: number;
      /** Hunger would cost health, or the cat would not wake up. */
      danger: 'starving' | 'fatal' | undefined;
      /** The cat would sleep through a gathering. */
      missesMeeting: boolean;
    };
export interface RestChoices extends Record<RestMode, RestAnswer> {
  /** Den where the player may lie down. */
  place: Id;
  /** The lesson of the day is done, so the player may sleep until the next one. */
  isDayDone: boolean;
}
/** What the last rest did. */
export interface WakeReport {
  mode: RestMode;
  day: number;
  minuteOfDay: number;
  /** Only values that differ. Rounded as in the HUD. */
  changes: readonly { stat: 'hp' | 'hunger' | 'energy'; before: number; after: number }[];
  /** Hunger on waking up, by its warning thresholds. */
  hunger: 'hungry' | 'veryHungry' | undefined;
  /** The rest crossed 06:00 and a new day began. */
  newDay: boolean;
  /** This sleep was the last thing to do for it. */
  lesson: Id | undefined;
}

/** Words for the portions in the pile, from none to plenty. */
export const PILE_STATES = ['critical', 'scarce', 'enough', 'good'] as const;

/** What speaks against eating now. The player decides, but never by accident. */
export interface MealDoubts {
  /** Cats in need would go short. */
  short: boolean;
  /** Reputation that this meal costs. */
  penalty: number;
  /** Already full, so most of the portion is wasted. */
  full: boolean;
}
/** How the clan is fed. Read while a panel holds the game. */
export interface Supply {
  /** The pile is in reach. */
  atPile: boolean;
  /** Cats of the clan and how many of them have eaten today. */
  cats: number;
  fed: number;
  /** An estimate, because weather and hunters can still change. */
  forecast: {
    day: number;
    meal: 'noon' | 'evening';
    /** Portions right before the meal, with those still on their way. */
    stock: number;
    coming: number;
    /** Cats that will want to eat then. */
    hungry: number;
    /** An emergency hunt is on its way. */
    emergency: boolean;
  };
  /** Piece that a meal from the pile would take. */
  oldest: Id | undefined;
  doubts: Record<'bag' | 'pile', MealDoubts>;
  /** Bundles in the healer's stock. */
  herbs: number;
  ration: { ok: true } | { ok: false; reason: 'tooFar' | 'notNeeded' | 'hasFood' | 'waiting' };
}
/** What the player can do with food and herbs from an open panel. */
export type HandCommand = Extract<
  ModalCommand,
  { type: 'EatPortion' | 'Drop' | 'DepositPrey' | 'DeliverHerb' | 'TakeRation' }
>;

/** Answer to the last thing the player did out in the world. */
export type Note =
  | { kind: 'aim'; lead: Lead }
  | { kind: 'prey'; prey: PreyKind; portions: number }
  | { kind: 'herb'; herb: Herb }
  /** Without room in the bag the catch stays where it is. */
  | { kind: 'caught'; prey: PreyKind; portions: number; isLying: boolean }
  | { kind: 'missed' | 'drinking' }
  /** What the water has given back. */
  | { kind: 'drank'; stamina: number }
  | { kind: 'refused'; reason: RefusalReason };
export type RefusalReason =
  | 'bagFull'
  | 'herbsFull'
  | 'tooFar'
  | 'unknownPlace'
  | 'noQuest'
  | 'noAim'
  /** Too little stamina, or no energy left to jump at all. */
  | 'tired'
  | 'exhausted'
  /** Prey on the land of another clan. */
  | 'foreign'
  /** In the middle of a jump. */
  | 'busy'
  | 'noseTired'
  /** Walked away from the water too early. */
  | 'notDrunk';
/** What happens in the clan while the world moves on. */
export type News =
  | { kind: 'day'; day: number }
  | { kind: 'spoiled'; portions: number }
  | { kind: 'hunters'; portions: number }
  | { kind: 'emergency' | 'low' };

/** Same object until one of its values changes. Every value compares by identity. */
export interface PlayView {
  /** Top panel. Those below it stay open. */
  panel: Panel | undefined;
  /** What has just been closed above it, so that its button gets the focus back. */
  closed: Panel | undefined;
  /** The page lost its focus and nothing else covers the game. */
  away: boolean;
  zone: ZoneId;
  /** Tile the player stands on. */
  x: number;
  y: number;
  /** Eighths of a turn from north, clockwise. */
  facing: number;
  maxStamina: number;
  /** Carried by the player. */
  prey: readonly PreyItem[];
  herbs: readonly HerbItem[];
  /** Portions. */
  pile: number;
  pileState: (typeof PILE_STATES)[number];
  /** What would answer now, and how many things are in reach. */
  target: Id | undefined;
  targets: number;
  /** Kind of the target if it is something to pick up. */
  thing: PreyKind | Herb | undefined;
  /** The place in reach, also while a cat there is the target. */
  place: Id | undefined;
  /** Zone behind the passage that does not let the player through. */
  blocked: ZoneId | undefined;
  found: Id | undefined;
  /** The newest answer. New objects each time, so the same one shows again. */
  note: Note | undefined;
  /** The newest ones. An empty list takes back all that still wait to be shown. */
  news: readonly News[] | undefined;
  warning: readonly { stat: 'hunger' | 'energy'; threshold: number; eventId: Id }[] | undefined;
  zones: Visits;
  discoveries: readonly Id[];
  /** Chosen on the map or in the world. */
  goal: Goal | undefined;
  lead: Lead | undefined;
  /** Zone behind the next passage of the route. Undefined within the zone of the lead. */
  via: ZoneId | undefined;
  /** Passages still ahead on the route. */
  way: readonly Id[];
  /** Where the route goes on in this zone. */
  waypoint: Vec2 | undefined;
  /** Around everything in between: eighths of a turn from north, clockwise, and tiles. */
  bearing: number;
  distance: number;
  sprint: boolean;
  sneak: boolean;
  /** Sneaking ends as soon as its key or its button is let go. */
  isSneakHeld: boolean;
  /** What the display shows by now. The first lessons bring one thing after the other. */
  known: readonly Feature[];
  /** What the lesson asks for right now, until it is in use. */
  wanted: Feature | undefined;
  /** What a jump would catch now. */
  quarry: Quarry | undefined;
  /** Why the cat cannot jump. */
  jumpLock: 'tired' | 'exhausted' | undefined;
  scent: 'off' | 'on' | 'rest';
  /** Kinds of what the player smells now. */
  smells: readonly ('prey' | 'herb')[];
  /** Eighths of a turn from north, clockwise: where the air carries every scent. */
  wind: number;
  /** Difficulty and aids belong to the game, not to the device. */
  settings: GameplaySettings;
  /** The last input came from a finger, not from a mouse or a key. */
  touch: boolean;
  save: 'idle' | 'pending' | 'saving' | 'saved' | 'unsaved';
  problem: Problem | undefined;
  canSave: boolean;
  /** In the middle of a jump, or drinking. */
  isBusy: boolean;
  /** Report of the last rest, kept until the next one. */
  wake: WakeReport | undefined;
  /** The last finished day of the clan. */
  report: DailyReport | undefined;
  talk: Talk | undefined;
  /** The talk stays open until its save is written. */
  mustSave: boolean;
  rank: Rank;
  /** Time that an objective counts moves on in the steps of its bar, not all the time. */
  quests: GameState['quests'];
  /** The quest in the banner, and which of its objectives the arrow leads to. */
  followed: Id | undefined;
  aim: Id | undefined;
  /** The newest objective that has been met. New objects each time. */
  progress: { quest: Id; objective: Id } | undefined;
  /** The clock stands until the lessons of the day are done. */
  isHeld: boolean;
  achievements: GameState['chronicle']['achievements'];
  /** An achievement to announce now. The next one waits until this one is dismissed. */
  award: Id | undefined;
}

/** The last save, as the way back after death. */
export interface Checkpoint {
  /** Rises with every save in the slot, also from another tab. */
  revision: number;
  day: number;
  minuteOfDay: number;
  zone: ZoneId;
  /** Active play since then. Sleep takes none. Undefined if another tab has saved. */
  lostMs: number | undefined;
}

/** Where the mentor sees the prey of the lesson. */
export interface Hint {
  /** Who says so. */
  npc: Id;
  /** The mentor has already helped before. */
  isAgain: boolean;
  /** It has fled, and another one comes there. */
  isGone: boolean;
  /** Eighths of a turn from north, clockwise, and tiles as the crow flies. */
  bearing: number;
  distance: number;
}
export interface Limits {
  /** Pieces and bundles in the bag. */
  readonly prey: number;
  readonly herbs: number;
  /** Portions in the pile and bundles in the healer's stock. */
  readonly pile: number;
  readonly stock: number;
  /** Days between two rations. */
  readonly rationDays: number;
  /** Stamina for one jump, and what the water gives back. */
  readonly jumpCost: number;
  readonly drink: number;
}

export interface Play {
  readonly look: Appearance;
  /** The name before the player becomes a warrior. */
  readonly apprenticeName: string;
  readonly atlas: Atlas;
  readonly limits: Limits;
  view: () => PlayView;
  vitals: () => HudView;
  subscribe: (onChange: () => void) => () => void;
  /** A source is one key or one finger. */
  press(source: string, action: Action): void;
  /** Acts on what the button has offered, unless that is gone or out of reach by now. */
  use(target: Id): void;
  /** A finger takes the stick. Both answer false when it does not hold the stick. */
  grip(source: string, vector: Vec2): boolean;
  steer(source: string, vector: Vec2): boolean;
  release(source: string): void;
  open(panel: Panel): void;
  /** Does nothing unless this panel is on top. */
  close(panel: Panel): void;
  resume: () => void;
  isOpen(zone: ZoneId): boolean;
  /** False for a goal that the map does not offer or where no way leads. */
  setGoal(goal: Goal | undefined): boolean;
  /** Read while the place panel is open. The game stands still then. */
  restOptions(): RestChoices;
  /** Rests from the open place panel. False when that is not possible now. */
  rest(mode: RestMode): boolean;
  /** Read while the panel of the mentor is open. */
  hint(): Hint | undefined;
  /** From the open panel of the aids or of the mentor. False when that is not possible now. */
  setAids(change: Partial<Pick<GameplaySettings, 'huntAssist' | 'aimAssist'>>): boolean;
  /** Read while the place panel is open: whether the water refreshes again. */
  isWaterFresh(): boolean;
  /** Goes from the open place panel to the water. Whoever keeps still for a moment drinks. */
  drink: () => void;
  /** Read while a panel is open. */
  supply(): Supply;
  /** From the open bag or place panel. False when that is not possible now. */
  handle(command: HandCommand): boolean;
  /** The share of the screen above the words of a talk. The world shows the cats there. */
  leaveRoom: (share: number) => void;
  /**
   * What of the display lies over the world. The world keeps the own cat in sight. Behind a
   * panel some of it is missing. That counts only while nothing else is known.
   */
  keepClear: (covers: readonly Cover[], isWhole: boolean) => void;
  /** Goes on to the next page, or back to the game after the last one. A question stays. */
  turnPage: () => void;
  /** Goes straight to the question or to the last page. */
  skipTalk: () => void;
  answer(option: Id): void;
  /** Gives the cat in the talk one portion of the oldest prey. */
  share: () => void;
  /** Open objectives of a quest that have a place or a cat to go to. Read under a panel. */
  aims(quest: Id): readonly Id[];
  /** From the open questbook. Lets the arrow lead to this quest, or to one of its objectives. */
  follow(quest: Id, objective?: Id): boolean;
  /** The player sees it now. It may come back after a panel, but it is heard only once. */
  showAward(id: Id): void;
  dismissAward(id: Id): void;
  /** By hand, or once more after a save that had to succeed. */
  save(): Promise<void>;
  /** Reads the last save again. Undefined if it cannot be loaded as it is. */
  checkpoint(): Promise<Checkpoint | undefined>;
  /** Writes the running game into a file. */
  exportNow(): Promise<Problem | undefined>;
  hasUnsaved(): boolean;
}
