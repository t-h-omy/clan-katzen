import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { content } from '../../src/game/content/index.ts';
import type { DailyReport } from '../../src/game/core/state.ts';
import { PlacePanel } from '../../src/ui/game/PlacePanel.tsx';
import type {
  Play,
  PlayView,
  RestAnswer,
  RestChoices,
  Supply,
  WakeReport,
} from '../../src/ui/game/port.ts';
import { WakePanel } from '../../src/ui/game/Rest.tsx';

type Offer = Extract<RestAnswer, { ok: true }>;

const no: RestAnswer = { ok: false, reason: 'tooEarly' };
const offer = (changes: Partial<Offer> = {}): RestAnswer => ({
  ok: true,
  day: 10,
  minuteOfDay: 360,
  energy: 100,
  danger: undefined,
  missesMeeting: false,
  ...changes,
});

function placePanel(choices: Partial<RestChoices>, id = 'apprenticeDen') {
  const all: RestChoices = {
    place: 'apprenticeDen',
    isDayDone: false,
    night: no,
    nap: no,
    gathering: no,
    evening: no,
    ...choices,
  };
  const play = { atlas: content, restOptions: () => all } as unknown as Play;
  return renderToStaticMarkup(
    createElement(PlacePanel, { play, view: {} as PlayView, id, day: 9 }),
  );
}
function wakePanel(
  wake: Partial<WakeReport>,
  view: Partial<PlayView> = {},
  { emergency = false } = {},
) {
  const report: WakeReport = {
    mode: 'night',
    day: 10,
    minuteOfDay: 360,
    changes: [],
    hunger: undefined,
    newDay: true,
    lesson: undefined,
    ...wake,
  };
  return renderToStaticMarkup(
    createElement(WakePanel, {
      play: {
        atlas: content,
        supply: () => ({ forecast: { emergency } }) as Supply,
      } as unknown as Play,
      view: { save: 'idle', problem: undefined, quests: {}, ...view } as PlayView,
      wake: report,
    }),
  );
}

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
/** Buttons in order, with everything read aloud together with them. */
const buttonsOf = (html: string) =>
  [...html.matchAll(/<button([^>]*)>([^<]*)<\/button>/g)].map(([, attributes = '', label]) => ({
    label,
    primary: attributes.includes('class="primary"'),
    disabled: attributes.includes('disabled'),
    first: attributes.includes('data-first-focus'),
    about: (/aria-describedby="([^"]*)"/.exec(attributes)?.[1] ?? '')
      .split(' ')
      .filter(Boolean)
      .map((id) => {
        const found = new RegExp(`id="${id}"[^>]*>([^<]*)<`).exec(html);
        if (!found) throw new Error(`Missing description ${id}`);
        return found[1];
      })
      .join(' '),
  }));

describe('rest in the place panel', () => {
  it('leads to the night in the evening and names the waking time', () => {
    expect(buttonsOf(placePanel({ night: offer() }))).toEqual([
      {
        label: 'Bis zum Morgen schlafen',
        primary: true,
        disabled: false,
        first: false,
        about: 'Du wachst an Tag 10 um 06:00 Uhr auf.',
      },
      { label: 'Schließen', primary: false, disabled: false, first: false, about: '' },
    ]);
  });

  it('puts the short rest first by day', () => {
    const html = placePanel({ night: offer(), nap: offer({ minuteOfDay: 960, energy: 45 }) });
    expect(buttonsOf(html)).toMatchObject([
      {
        label: 'Zwei Stunden ruhen',
        primary: true,
        about: 'Du wachst um 16:00 Uhr auf. Deine Energie steigt auf 45.',
      },
      { label: 'Bis zum Morgen schlafen', primary: false },
      { label: 'Schließen', first: false },
    ]);
  });

  it('warns about the gathering first and leads to the rest before it', () => {
    const night = offer({ day: 11, missesMeeting: true });
    const html = placePanel({ night, gathering: offer({ minuteOfDay: 1290 }) });
    expect(html.indexOf('rest-meeting')).toBeLessThan(html.indexOf('<button'));
    const [gathering, sleep, close] = buttonsOf(html);
    expect(gathering).toMatchObject({
      label: 'Bis zur Versammlung ruhen',
      primary: true,
      about: 'Du wachst um 21:30 Uhr auf, eine halbe Stunde vor Beginn.',
    });
    expect(sleep).toMatchObject({ label: 'Bis zum Morgen schlafen', primary: false });
    expect(sleep?.about).toContain('Wenn du bis zum Morgen schläfst, verpasst du sie.');
    expect(close?.first).toBe(false);
  });

  it.each<[string, Partial<Offer>, string]>([
    ['misses the gathering', { missesMeeting: true }, 'verpasst du sie'],
    ['costs health', { danger: 'starving' }, 'verlierst du Gesundheit'],
    ['kills', { danger: 'fatal' }, 'Dann geht es am letzten Speicherpunkt weiter.'],
  ])('starts on the way out if the only rest %s', (_, changes, warning) => {
    const [night, close] = buttonsOf(placePanel({ night: offer(changes) }));
    expect(night).toMatchObject({ primary: false, disabled: false, first: false });
    expect(night?.about).toContain(warning);
    // No waking time for a cat that would not wake up.
    expect(night?.about.includes('Du wachst')).toBe(changes.danger !== 'fatal');
    expect(close).toMatchObject({ label: 'Schließen', first: true });
  });

  it('keeps the warning with the rest it belongs to', () => {
    const html = placePanel({
      nap: offer({ minuteOfDay: 960, energy: 45 }),
      night: offer({ danger: 'starving' }),
    });
    const [nap, night, close] = buttonsOf(html);
    expect(nap).toMatchObject({ primary: true });
    expect(nap?.about).not.toContain('hungrig');
    expect(night).toMatchObject({ primary: false });
    expect(night?.about).toContain('Du wirst im Schlaf hungern.');
    expect(close?.first).toBe(false);
  });

  it('starts on the way out if a harmful nap stands before a safe rest', () => {
    const html = placePanel({
      nap: offer({ minuteOfDay: 1310, danger: 'starving' }),
      gathering: offer({ minuteOfDay: 1290 }),
      night: offer({ day: 11, missesMeeting: true, danger: 'starving' }),
    });
    expect(buttonsOf(html)).toMatchObject([
      { label: 'Zwei Stunden ruhen', primary: false, first: false },
      { label: 'Bis zur Versammlung ruhen', primary: true, first: false },
      { label: 'Bis zum Morgen schlafen', primary: false, first: false },
      { label: 'Schließen', first: true },
    ]);
  });

  it.each([
    ['tooEarly', 'Schlafen kannst du ab 20:00 Uhr'],
    ['lesson', 'Deine Ausbildung wartet auf dich.'],
    ['unsafe', 'Hier kannst du nicht sicher schlafen.'],
  ] as const)('explains a locked night: %s', (reason, start) => {
    const [night, close] = buttonsOf(placePanel({ night: { ok: false, reason } }));
    expect(night).toMatchObject({ label: 'Bis zum Morgen schlafen', disabled: true });
    expect(night?.about.startsWith(start)).toBe(true);
    expect(close?.label).toBe('Schließen');
  });

  it('offers no rest anywhere else, and no water from the marsh', () => {
    for (const id of ['warriorDen', 'marsh']) {
      expect(buttonsOf(placePanel({ night: offer() }, id)), id).toHaveLength(1);
    }
  });
});

describe('report after a rest', () => {
  it('shows only what changed and reads the arrow as words', () => {
    const html = wakePanel({ changes: [{ stat: 'hunger', before: 90, after: 77 }] });
    expect(plain(html)).toContain('Ausgeschlafen Tag 10, 06:00 Uhr Hunger');
    expect(html).toContain('<span aria-hidden="true">90 → 77</span>');
    expect(html).toContain('<span class="spoken">von 90 auf 77</span>');
    expect(html).not.toContain('Gesundheit');
    expect(wakePanel({})).not.toContain('<dl');
    expect(buttonsOf(html)).toMatchObject([
      { label: 'Neuen Tag beginnen', primary: true, first: true },
    ]);
    expect(html).toContain('aria-describedby="wake-time"');
  });

  it('sums up the finished day of the clan', () => {
    const report: DailyReport = {
      day: 9,
      opening: 14,
      incoming: { npc: 10, player: 4, companion: 1, event: 2, grant: 0 },
      eaten: { clan: 14, player: 1 },
      direct: { clan: 0, player: 2 },
      spoiled: { pile: 1, bag: 1, ground: 0 },
      refused: 0,
      closing: 15,
      cats: 16,
      fed: 14,
      reputationChange: 0,
    };
    const text = plain(wakePanel({}, { report }));
    expect(text).toContain(
      'Tagesbericht für Tag 9 Von dir gebracht 5 Portionen Vom Clan gejagt 12 Portionen ' +
        'Gefressen 17 Portionen Verdorben 2 Portionen Versorgte Katzen 14/16 ' +
        'Haufen am Morgen 15 Portionen',
    );
    // Only what has happened.
    expect(text).not.toContain('Notjagd');
    expect(text).not.toContain('Ruf');
    const hard = { ...report, incoming: { ...report.incoming, grant: 1 }, reputationChange: -3 };
    const told = plain(wakePanel({}, { report: hard }, { emergency: true }));
    expect(told).toContain('Aus der Notjagd 1 Portion ');
    expect(told).toContain('Dein Ruf −3');
    expect(told).toContain('Der Clan hungert. Eine Notjagd ist unterwegs.');
    expect(plain(wakePanel({ mode: 'nap', newDay: false }, { report }))).not.toContain('bericht');
  });

  it.each([
    ['hungry', 'Du bist hungrig. Friss bald etwas.'],
    ['veryHungry', 'Du bist sehr hungrig. Friss so bald wie möglich.'],
  ] as const)('gives one hint about food: %s', (hunger, hint) => {
    const html = wakePanel({ hunger });
    expect(plain(html)).toContain(hint);
    // Read aloud together with the title.
    expect(html).toContain('aria-describedby="wake-time wake-hunger"');
    expect(html).toContain('id="wake-hunger"');
    expect(plain(wakePanel({}))).not.toContain('Friss');
  });

  it('says for a new day whether the morning is safe', () => {
    const status = (view: Partial<PlayView>) => plain(wakePanel({}, view));
    expect(status({ save: 'saving' })).toContain('Wird gespeichert …');
    expect(status({ save: 'saved' })).toContain('Der Morgen ist gespeichert.');
    expect(status({ save: 'pending' })).toContain('sobald es dir besser geht');
    const failed = status({ save: 'unsaved', problem: 'quota' });
    expect(failed).toContain('Nicht gespeichert. Der Speicher ist voll.');
    expect(failed).toContain('Im Pausenmenü findest du „Erneut versuchen“ und „Notexport“.');
    const overtaken = status({ save: 'unsaved', problem: 'conflict' });
    expect(overtaken).toContain('inzwischen in einem anderen Tab gespeichert');
    expect(overtaken).toContain('Im Pausenmenü findest du „Notexport“.');
    expect(overtaken).not.toContain('Erneut versuchen');
  });

  it('names the lesson that the night has finished, and what comes after it', () => {
    const quests = Object.fromEntries(
      ['T01', 'T02', 'T03', 'T04'].map((id) => [
        id,
        { id, defId: id, status: id === 'T04' ? 'available' : 'completed' },
      ]),
    ) as unknown as PlayView['quests'];
    const html = wakePanel({ lesson: 'T03' }, { quests });
    const [, about = ''] = /<dialog[^>]*aria-describedby="([^"]*)"/.exec(html) ?? [];
    expect(about.split(' ')).toEqual(['wake-time', 'wake-lesson']);
    expect(html).toContain('id="wake-lesson"');
    const title = (id: string) => {
      const def = content.quests.find((quest) => quest.id === id);
      return content.texts[def?.titleKey ?? ''] ?? 'missing';
    };
    expect(plain(html)).toContain(`✓ Lektion geschafft: ${title('T03')}`);
    expect(plain(html)).toContain(`Die nächste heißt „${title('T04')}“.`);
    expect(wakePanel({}, { quests })).not.toContain('wake-lesson');
  });

  it('claims nothing about saving after a rest without a new day', () => {
    const html = plain(wakePanel({ mode: 'nap', newDay: false }, { save: 'saved' }));
    expect(html).toContain('Ausgeruht');
    expect(html).toContain('Weiter');
    expect(html).not.toContain('gespeichert');
  });
});
