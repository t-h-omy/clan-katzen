import { beforeEach, describe, expect, it } from 'vitest';
import { world } from '../../src/app/rules.ts';
import type { Heard, SoundView } from '../../src/app/sound-view.ts';
import { createSoundView } from '../../src/app/sound-view.ts';
import { content } from '../../src/game/content/index.ts';
import type { DomainFact, FactType } from '../../src/game/core/commands.ts';
import type { Sounding } from '../../src/game/core/sound.ts';
import type { SceneCat, SceneEffect, SceneFrame, ScenePrey } from '../../src/game/core/stage.ts';
import type { GameState, PlayerAction } from '../../src/game/core/state.ts';
import type { Lead, Panel, PlayView, TalkPage, WakeReport } from '../../src/ui/game/port.ts';
import { factOf } from '../fixtures/facts.ts';
import { freeGame } from '../fixtures/game.ts';

const NOON = 12 * 60;
let view: SoundView;
beforeEach(() => {
  view = createSoundView({ world, content });
});

interface Change {
  scene?: Partial<SceneFrame>;
  cat?: Partial<SceneCat>;
  view?: Partial<PlayView>;
  panels?: readonly Panel[];
  award?: string;
  isFestive?: boolean;
  isDead?: boolean;
}
const momentOf = (state: GameState, change: Change = {}): Heard => {
  const { player } = state;
  const cat = { id: player.id, pos: player.pos, ...change.cat } as SceneCat;
  return {
    state,
    scene: { nowMs: 0, cats: [cat], prey: [], effects: [], ...change.scene },
    view: { talk: undefined, note: undefined, wake: undefined, ...change.view },
    panels: change.panels ?? [],
    award: change.award,
    isFestive: change.isFestive ?? false,
    isDead: change.isDead ?? false,
  };
};
/** The report after a rest. */
const wakeOf = (change: Partial<WakeReport> = {}) =>
  ({ mode: 'night', newDay: true, ...change }) as WakeReport;
/** What is heard of this moment, without what was there before. */
const show = (state: GameState, change?: Change) => view.show(momentOf(state, change));
const namesOf = (cues: readonly Sounding[]) => cues.map(({ cue }) => cue);
const at = (zone: GameState['player']['pos']['zone'], minute = NOON) => {
  const state = freeGame(5, minute);
  state.player.pos = { zone, x: 20, y: 16 };
  return state;
};

describe('music', () => {
  it('belongs to the place, and at night to the night', () => {
    const musicAt = (...args: Parameters<typeof at>) => show(at(...args)).music;
    expect([musicAt('camp'), musicAt('oak'), musicAt('sand')]).toEqual([
      'camp',
      'forest',
      'forest',
    ]);
    expect([19.9, 20, 23, 0, 4.9, 5].map((hour) => musicAt('camp', hour * 60))).toEqual([
      'camp',
      'night',
      'night',
      'night',
      'night',
      'camp',
    ]);
  });

  it('celebrates with the clan, and nothing lowers it then', () => {
    const talk = { kind: 'page', speaker: 'leader' } as TalkPage;
    const speech: Change = { view: { talk }, panels: ['talk'] };
    const feast = { ...speech, isFestive: true };
    expect(show(at('camp'), feast)).toMatchObject({ music: 'ceremony', hush: undefined });
    expect(show(at('camp'), speech)).toMatchObject({ music: 'camp', hush: 'panel' });
  });

  it('sleeps with the cat and ends with its life', () => {
    const state = at('camp', 6 * 60);
    const musicOf = (wake: WakeReport, panels: readonly Panel[]) =>
      show(state, { view: { wake }, panels }).music;
    expect(musicOf(wakeOf(), ['rest'])).toBe('night');
    // Also while the pause lies over the report.
    expect(musicOf(wakeOf(), ['rest', 'pause'])).toBe('night');
    expect(musicOf(wakeOf(), [])).toBe('camp');
    expect(musicOf(wakeOf({ newDay: false }), ['rest'])).toBe('camp');
    expect(show(state, { isDead: true }).music).toBeUndefined();
  });

  it('steps back for panels and stalking, but not for the settings', () => {
    const state = at('oak');
    expect(show(state).hush).toBeUndefined();
    expect(show(state, { panels: ['map'] }).hush).toBe('panel');
    expect(show(state, { panels: ['pause', 'settings'] }).hush).toBeUndefined();
    state.player.gait = 'crouch';
    expect(show(state).hush).toBe('sneak');
    expect(show(state, { panels: ['map'] }).hush).toBe('panel');
  });
});

describe('the surroundings', () => {
  it('have crickets and owls at night and birds by day', () => {
    const hours = [5, 12, 19, 19.75, 21, 4.75, 20.5];
    const heard = hours.map((hour) => show(at('oak', hour * 60)));
    expect(heard.map(({ caller }) => caller)).toEqual([
      'bird',
      'bird',
      'bird',
      'bird',
      'owl',
      'owl',
      undefined,
    ]);
    const crickets = heard.map(({ ambience }) => Number((ambience.crickets ?? 0).toFixed(2)));
    expect(crickets).toEqual([0.33, 0, 0, 0.5, 1, 0.5, 1]);
    const winter = { ...at('oak', 23 * 60), season: 'leafbare' as const };
    expect(show(winter).ambience.crickets).toBe(0);
  });

  it('have wind everywhere, and the camp lies sheltered', () => {
    const [camp, oak] = (['camp', 'oak'] as const).map((zone) => show(at(zone, 23 * 60)).ambience);
    for (const name of ['wind', 'crickets'] as const) {
      expect(camp?.[name], name).toBeGreaterThan(0.3);
      expect(camp?.[name], name).toBeLessThan(oak?.[name] ?? 0);
      expect(oak?.[name], name).toBe(1);
    }
  });

  it('let the water be heard only close to it', () => {
    const state = at('creek');
    const spring = content.pois.find(({ icon, zone }) => icon === 'water' && zone !== 'camp');
    if (!spring) throw new Error('no water');
    const hear = (x: number) => {
      state.player.pos = { zone: spring.zone, x, y: spring.y };
      return show(state).ambience.water ?? 0;
    };
    const near = hear(spring.x);
    expect(near).toBeGreaterThan(0.5);
    // Somewhere on the way through the zone there is none at all.
    const { width } = content.zones.find(({ id }) => id === spring.zone) ?? { width: 0 };
    expect(Math.min(...Array.from({ length: width - 2 }, (_, x) => hear(x + 1)))).toBe(0);
  });
});

describe('what happens', () => {
  /** Everything that the facts let the player hear. */
  const after = (facts: readonly DomainFact[], state = at('camp'), change: Change = {}) => {
    show(state, change);
    view.hear(facts);
    return show(state, change).cues;
  };
  const fact = (...args: Parameters<typeof factOf> extends [unknown, ...infer R] ? R : never) =>
    factOf(at('camp'), ...args);

  it('is heard once', () => {
    const facts = [fact('scentChanged', { on: true })];
    expect(namesOf(after(facts))).toEqual(['smell']);
    expect(show(at('camp')).cues).toEqual([]);
    expect(namesOf(after([fact('scentChanged', { on: false })]))).toEqual(['smellOff']);
  });

  it('has a sound of its own for everything that matters', () => {
    const state = at('camp');
    /** Only its kind says what is heard, apart from these few. */
    const plain = (type: FactType, payload: object = {}) => factOf(state, type, payload as never);
    const lesson = (status: string) => plain('questChanged', { instanceId: 'T01', status });
    const heard: readonly (readonly [DomainFact, string[]])[] = [
      [lesson('active'), ['quest']],
      [lesson('completed'), ['done']],
      // That it waits for its report has been heard as the last aim was met.
      [lesson('ready'), []],
      [plain('needWarning'), ['warning']],
      [plain('supplyLow'), ['warning']],
      [plain('consumed'), ['eat']],
      [plain('rationTaken'), ['eat']],
      [plain('preyCollected'), ['rustle']],
      [plain('preyDropped'), ['rustle']],
      [plain('handedOver'), ['rustle']],
      [plain('preyDeposited'), ['rustle']],
      [plain('herbPicked'), ['rustle']],
      [plain('herbsDelivered'), ['rustle']],
      [plain('dayOpened'), ['morning']],
      // What is seen in the world has its sound from there, so that it is heard only once.
      [plain('preyCaught'), []],
      [plain('missed'), []],
    ];
    for (const [news, names] of heard) {
      view = createSoundView({ world, content });
      const { type, payload } = news;
      expect(namesOf(after([news], state)), `${type} ${JSON.stringify(payload)}`).toEqual(names);
    }
  });

  it('tells a story with one tune, and the next tune waits', () => {
    const quest = (status: 'active' | 'completed') =>
      fact('questChanged', { instanceId: 'T01', status });
    const met = fact('objectiveMet', { instanceId: 'T01', objectiveId: 'one' });
    show(at('camp'));
    view.hear([met, quest('active'), quest('completed')]);
    expect(show(at('camp'), { award: 'A01' }).cues).toEqual([
      { cue: 'done', delayMs: 0 },
      { cue: 'award', delayMs: 1200 },
    ]);
    view.hear([met]);
    expect(show(at('camp')).cues).toEqual([{ cue: 'met', delayMs: 1650 }]);
  });

  it('is softer the farther away a cat of the clan eats', () => {
    const state = at('camp');
    const [near, far] = Object.values(state.npcs);
    if (!near || !far) throw new Error('no cats');
    const { x, y } = state.player.pos;
    near.pos = { zone: 'camp', x: x + 1, y };
    far.pos = { zone: 'camp', x: x + 9, y };
    const loudness = [near, far].map(
      ({ id }) => after([fact('fed', { npc: id, itemId: 'prey1' })], state)[0]?.gain ?? 0,
    );
    expect(loudness[0]).toBeCloseTo(0.6);
    expect(loudness[1]).toBeGreaterThan(0);
    expect(loudness[1]).toBeLessThan(0.3);
    far.pos = { zone: 'oak', x, y };
    expect(after([fact('fed', { npc: far.id, itemId: 'prey1' })], state)).toEqual([]);
  });

  it('is as loud as the nearest of those who eat together', () => {
    const state = at('camp');
    const { x, y } = state.player.pos;
    const cats = Object.values(state.npcs);
    // The ones that eat first are too far away to be heard.
    const meals = [20, 12, 9, 3, 6].flatMap((away, index) => {
      const cat = cats[index];
      if (!cat) return [];
      cat.pos = { zone: 'camp', x: x + away, y };
      return [fact('fed', { npc: cat.id, itemId: 'prey1' })];
    });
    const together = after(meals, state);
    expect(namesOf(together)).toEqual(['eat']);
    expect(together).toEqual(after(meals.slice(3, 4), state));
    expect(after(meals.slice(0, 2), state)).toEqual([]);
  });
});

describe('a rest', () => {
  const happened = [
    factOf(at('camp'), 'needWarning', { stat: 'hunger', threshold: 30 }),
    factOf(at('camp'), 'fed', { npc: 'leader', itemId: 'prey1' }),
    factOf(at('camp'), 'dayOpened', { day: 6 }),
  ];
  /** What is heard as soon as the cat has lain down. */
  const after = (wake: WakeReport, change: Change = {}) => {
    show(at('camp'), { panels: ['place'] });
    view.hear(happened);
    const { cues } = show(at('camp'), { view: { wake }, panels: ['rest'], ...change });
    return cues.map(({ cue, delayMs = 0 }) => [cue, delayMs]);
  };

  it('ends with the morning, what it has brought and what it has cost, one after the other', () => {
    expect(after(wakeOf())).toEqual([
      ['evening', 0],
      ['morning', 1700],
    ]);
    view = createSoundView({ world, content });
    expect(after(wakeOf({ lesson: 'T03', hunger: 'hungry' }))).toEqual([
      ['evening', 0],
      ['morning', 1700],
      ['done', 2900],
      ['warning', 4100],
    ]);
    // Awake nobody misses the morning either.
    view = createSoundView({ world, content });
    show(at('camp'));
    view.hear(happened.slice(2));
    expect(show(at('camp')).cues).toEqual([{ cue: 'morning', delayMs: 0 }]);
  });

  it('keeps to itself what has happened in the meantime', () => {
    expect(after(wakeOf({ mode: 'evening', newDay: false }))).toEqual([['evening', 0]]);
    view = createSoundView({ world, content });
    expect(after(wakeOf(), { isDead: true })).toEqual([['lost', 0]]);
  });

  it('is heard once, also if the pause lies over its report for a while', () => {
    const wake = wakeOf();
    after(wake);
    const heard = (...panels: Panel[]) =>
      namesOf(show(at('camp', 6 * 60), { view: { wake }, panels }).cues);
    expect(heard('rest')).toEqual([]);
    expect(heard('rest', 'pause')).toEqual(['open']);
    expect(heard('rest')).toEqual([]);
    expect(heard()).toEqual([]);
  });
});

describe('what can be seen', () => {
  const leap = (phase: 'coil' | 'air' | 'land'): Change => ({ cat: { leap: { phase, share: 0 } } });

  it('the cat jumps once, when its paws leave the ground', () => {
    const state = at('sand');
    const heard = [leap('coil'), leap('air'), leap('air'), leap('land'), {}].map((change) =>
      namesOf(show(state, change).cues),
    );
    expect(heard).toEqual([[], ['leap'], [], [], []]);
  });

  it('a catch is heard in the moment of its picture, and only once', () => {
    const state = at('sand');
    const effects: SceneEffect[] = [{ id: 1, kind: 'caught', startMs: 50, pos: { x: 1, y: 1 } }];
    expect(show(state, { scene: { effects } }).cues).toEqual([{ cue: 'caught', delayMs: 50 }]);
    expect(show(state, { scene: { effects, nowMs: 16 } }).cues).toEqual([]);
    const missed: SceneEffect[] = [{ id: 2, kind: 'missed', startMs: 50, pos: { x: 1, y: 1 } }];
    expect(show(state, { scene: { effects: missed } }).cues).toEqual([
      { cue: 'missed', delayMs: 50 },
    ]);
  });

  it('a cat that drinks is heard as it begins', () => {
    const state = at('creek');
    const drinking = structuredClone(state);
    drinking.player.action = { kind: 'drink' } as PlayerAction;
    const heard = [state, drinking, drinking, state, drinking].map((now) =>
      namesOf(show(now).cues),
    );
    expect(heard).toEqual([[], ['drink'], [], [], ['drink']]);
  });

  it('a new friendship sounds together with its sign, not while they still talk', () => {
    const state = at('camp');
    const news = [factOf(state, 'bondChanged', { npc: 'leader', before: 19, after: 20 })];
    view.hear(news);
    expect(show(state, { panels: ['talk'] }).cues).toEqual([]);
    const effects: SceneEffect[] = [
      { id: 1, kind: 'bond', startMs: 50, pos: { x: 1, y: 1 }, cat: 'leader' },
    ];
    expect(show(state, { scene: { effects } }).cues).toEqual([{ cue: 'bond', delayMs: 50 }]);
  });

  it('every piece lands on the pile, and somebody purrs at the end', () => {
    const effects = [0, 90].map((startMs, index): SceneEffect => ({
      id: index + 1,
      kind: 'delivered',
      startMs,
      pos: { x: 1, y: 1 },
    }));
    const { cues } = show(at('camp'), { scene: { effects } });
    expect(cues.map(({ cue, delayMs }) => [cue, delayMs])).toEqual([
      ['rustle', 300],
      ['rustle', 390],
      ['purr', 690],
    ]);
  });

  it('prey is heard when it notices something, and again when it runs', () => {
    const state = at('sand');
    const { x, y } = state.player.pos;
    const mouse = (notice: 0 | 1 | 2, away = 3): Change => ({
      scene: { prey: [{ id: 'm1', notice, pos: { x: x + away, y } } as ScenePrey] },
    });
    // A game that has just been loaded repeats nothing.
    const notices = [2, 0, 1, 1, 2, 0, 1] as const;
    const heard = notices.map((notice) => namesOf(show(state, mouse(notice)).cues));
    expect(heard).toEqual([[], [], ['noticed'], [], ['startled'], [], ['noticed']]);
    show(state, mouse(0));
    const far = show(state, mouse(1, 12)).cues[0]?.gain ?? 0;
    expect(far).toBeGreaterThan(0.3);
    expect(far).toBeLessThan(0.5);
  });
});

describe('what the screen says', () => {
  it('a refusal and an achievement are heard as they come', () => {
    const state = at('camp');
    const refused = { kind: 'refused', reason: 'tired' } as const;
    const lead = {} as Lead;
    const heard = [
      { view: { note: refused } },
      { view: { note: refused } },
      // The same answer to another press.
      { view: { note: { ...refused } } },
      {},
      { award: 'A01' },
      { award: 'A01' },
      { award: 'A02' },
      { view: { note: { kind: 'aim', lead } } },
    ] as const satisfies Change[];
    expect(heard.map((change) => namesOf(show(state, change).cues))).toEqual([
      ['refused'],
      [],
      ['refused'],
      [],
      ['award'],
      [],
      ['award'],
      ['press'],
    ]);
  });

  it('a panel is heard when it opens, not when it comes back from below another', () => {
    const state = at('camp');
    const stacks: (readonly Panel[])[] = [
      ['map'],
      ['map'],
      [],
      ['pause'],
      ['pause', 'settings'],
      ['pause'],
      // One takes the place of the other.
      ['quests'],
    ];
    expect(stacks.map((panels) => namesOf(show(state, { panels }).cues))).toEqual([
      ['open'],
      [],
      [],
      ['open'],
      ['open'],
      [],
      ['open'],
    ]);
  });

  it('whoever begins to speak is heard with an own voice', () => {
    const state = at('camp');
    const kit = content.npcs.find(({ role }) => role === 'kit');
    if (!kit) throw new Error('no kit');
    const page = (speaker: string, card?: 'name') => ({
      view: { talk: { kind: 'page', speaker, card } as TalkPage },
      panels: ['talk'] as const,
    });
    const [leader, again, high, name] = [
      page('leader'),
      page('leader'),
      page(kit.id),
      page('leader', 'name'),
    ].map((change) => show(state, change).cues);
    expect(namesOf(leader ?? [])).toEqual(['mew']);
    expect(again).toEqual([]);
    expect(high?.[0]?.pitch).toBeGreaterThan(1.3);
    expect(leader?.[0]?.pitch).toBeLessThan(1.15);
    expect(leader?.[0]?.pitch).toBeGreaterThan(0.85);
    // At this moment the whole clan calls.
    expect(namesOf(name ?? [])).toEqual(['cheer']);
  });

  it('death is heard once', () => {
    const state = at('sand');
    expect(namesOf(show(state, { isDead: true }).cues)).toEqual(['lost']);
    expect(show(state, { isDead: true }).cues).toEqual([]);
  });
});
