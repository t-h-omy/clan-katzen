import { useRef, useState } from 'react';
import { text } from '../../game/content/de.ts';
import type { SaveEnvelope } from '../../game/core/save.ts';
import { Portrait } from '../cat.tsx';
import { Confirm, Screen } from '../parts.tsx';
import type { Attempt, SlotActions, SlotCard, SlotList } from '../ports.ts';

function playedText(ms: number): string {
  const total = Math.floor(ms / 60_000);
  const minutes = total % 60;
  if (total < 60) return text('slots.minutes', { minutes });
  return text('slots.hours', { hours: Math.floor(total / 60), minutes });
}
const dateText = (iso: string) =>
  new Date(iso).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });

function Summary({ envelope: { payload, createdAt } }: { envelope: SaveEnvelope }) {
  const { player, day, season, world } = payload;
  return (
    <div className="summary">
      <Portrait look={player.appearance} />
      <div>
        <h3>{player.currentName}</h3>
        <p>{text(`rank.${player.rank}`)}</p>
        <p>{text('slots.day', { day, season: text(`season.${season}`) })}</p>
        <p>{text('slots.played', { time: playedText(world.playedTime) })}</p>
        <p>{text('slots.saved', { date: dateText(createdAt) })}</p>
      </div>
    </div>
  );
}

/** Cards of all places. The caller decides which buttons they have. */
function SlotCards({
  slots,
  onRetry,
  buttons,
}: {
  slots: SlotList;
  onRetry: () => void;
  buttons: (card: SlotCard) => React.ReactNode;
}) {
  if (slots.kind === 'loading') return <p role="status">{text('menu.loading')}</p>;
  if (slots.kind === 'failed') {
    return (
      <div className="notice" role="alert">
        <p>{text('storage.readFailed')}</p>
        <button type="button" onClick={onRetry}>
          {text('common.retry')}
        </button>
      </div>
    );
  }
  return (
    <ul className="slots">
      {slots.cards.map((card) => (
        <li key={card.slotId}>
          <h2>{text('slots.name', { slot: card.slotId })}</h2>
          {card.status !== 'ready' && <p className="note">{text(`slots.${card.status}`)}</p>}
          {'envelope' in card && <Summary envelope={card.envelope} />}
          <div className="actions">{buttons(card)}</div>
        </li>
      ))}
    </ul>
  );
}

type Question =
  | { kind: 'remove'; card: SlotCard }
  | { kind: 'convert'; card: SlotCard }
  | { kind: 'import'; card: SlotCard; file: File; migrate: boolean }
  | { kind: 'convertImport'; card: SlotCard; file: File; overwrite: boolean };

const QUESTIONS = {
  remove: ['slots.removeTitle', 'slots.removeText', 'slots.remove'],
  convert: ['slots.convertTitle', 'slots.convertText', 'slots.convert'],
  import: ['slots.importTitle', 'slots.importText', 'slots.replace'],
  convertImport: ['slots.convertTitle', 'slots.convertText', 'slots.convert'],
} as const;

export function Slots({
  slots,
  actions,
  guest,
  onRetry,
  onLoad,
  onBack,
}: {
  slots: SlotList;
  actions: SlotActions;
  guest: boolean;
  onRetry: () => void;
  onLoad: (card: SlotCard) => void;
  onBack: () => void;
}) {
  const [question, setQuestion] = useState<Question>();
  const [message, setMessage] = useState<{ text: string; bad: boolean }>();
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const importTo = useRef<SlotCard>(undefined);

  const attempt = async (
    card: SlotCard,
    work: () => Attempt,
    done: 'imported' | 'exported' | 'removed' | 'converted',
  ) => {
    setBusy(true);
    setMessage(undefined);
    const problem = await work();
    setBusy(false);
    const good = text(`slots.${done}`, { slot: card.slotId });
    setMessage(
      problem ? { text: text(`problem.${problem}`), bad: true } : { text: good, bad: false },
    );
  };

  /** The store checks the file before it asks to replace or convert anything. */
  const importFile = async (
    card: SlotCard,
    file: File,
    consent: { overwrite: boolean; migrate: boolean },
  ) => {
    setBusy(true);
    setMessage(undefined);
    const problem = await actions.importFile(card, file, consent);
    setBusy(false);
    if (problem === 'olderSchema' && !consent.migrate) {
      setQuestion({ kind: 'convertImport', card, file, overwrite: consent.overwrite });
    } else if (problem === 'occupied' && !consent.overwrite) {
      setQuestion({ kind: 'import', card, file, migrate: consent.migrate });
    } else await attempt(card, () => Promise.resolve(problem), 'imported');
  };

  const answer = () => {
    if (!question) return;
    const { card } = question;
    setQuestion(undefined);
    if (question.kind === 'remove') void attempt(card, () => actions.remove(card), 'removed');
    else if (question.kind === 'convert') {
      void attempt(card, () => actions.migrate(card), 'converted');
    } else if (question.kind === 'import') {
      void importFile(card, question.file, { overwrite: true, migrate: question.migrate });
    } else {
      void importFile(card, question.file, { overwrite: question.overwrite, migrate: true });
    }
  };

  const named = (card: SlotCard, key: 'load' | 'export' | 'import' | 'remove' | 'convert') => ({
    type: 'button' as const,
    disabled: busy,
    'aria-label': `${text(`slots.${key}`)}, ${text('slots.name', { slot: card.slotId })}`,
  });

  const buttons = (card: SlotCard) => (
    <>
      {'envelope' in card && (
        <>
          <button
            {...named(card, 'load')}
            className="primary"
            onClick={() => {
              onLoad(card);
            }}
          >
            {text(card.status === 'previous' ? 'slots.loadPrevious' : 'slots.load')}
          </button>
          <button
            {...named(card, 'export')}
            onClick={() => void attempt(card, () => actions.exportSlot(card), 'exported')}
          >
            {text('slots.export')}
          </button>
        </>
      )}
      {card.status === 'older' && (
        <button
          {...named(card, 'convert')}
          className="primary"
          onClick={() => {
            setQuestion({ kind: 'convert', card });
          }}
        >
          {text('slots.convert')}
        </button>
      )}
      {card.status !== 'newer' && (
        <button
          {...named(card, 'import')}
          onClick={() => {
            importTo.current = card;
            picker.current?.click();
          }}
        >
          {text('slots.import')}
        </button>
      )}
      {card.status !== 'empty' && (
        <button
          {...named(card, 'remove')}
          className="danger"
          onClick={() => {
            setQuestion({ kind: 'remove', card });
          }}
        >
          {text('slots.remove')}
        </button>
      )}
    </>
  );

  return (
    <Screen
      title={text('slots.title')}
      footer={
        <button type="button" onClick={onBack}>
          {text('common.back')}
        </button>
      }
    >
      {guest && <p className="notice">{text('storage.guestActive')}</p>}
      <p className={message?.bad ? 'problem' : 'message'} role="status">
        {message?.text}
      </p>
      <SlotCards slots={slots} onRetry={onRetry} buttons={buttons} />
      <input
        ref={picker}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          const card = importTo.current;
          // The same file can be chosen again after a failure.
          event.target.value = '';
          if (file && card) void importFile(card, file, { overwrite: false, migrate: false });
        }}
      />
      {question && (
        <Confirm
          key={question.kind}
          title={text(QUESTIONS[question.kind][0], { slot: question.card.slotId })}
          confirm={text(QUESTIONS[question.kind][2])}
          onConfirm={answer}
          onCancel={() => {
            setQuestion(undefined);
          }}
        >
          <p>{text(QUESTIONS[question.kind][1])}</p>
        </Confirm>
      )}
    </Screen>
  );
}

/** First step of a new game. Nothing is replaced yet. */
export function SlotChoice({
  slots,
  guest,
  onRetry,
  onChoose,
  onCancel,
}: {
  slots: SlotList;
  guest: boolean;
  onRetry: () => void;
  onChoose: (card: SlotCard) => void;
  onCancel: () => void;
}) {
  const [replacing, setReplacing] = useState<SlotCard>();
  return (
    <Screen
      title={text('slots.chooseTitle')}
      footer={
        <button type="button" onClick={onCancel}>
          {text('common.cancel')}
        </button>
      }
    >
      {guest && <p className="notice">{text('storage.guestActive')}</p>}
      <SlotCards
        slots={slots}
        onRetry={onRetry}
        buttons={(card) => {
          const empty = card.status === 'empty';
          const label = text(empty ? 'slots.start' : 'slots.replace');
          return (
            <button
              type="button"
              className={empty ? 'primary' : ''}
              disabled={card.status === 'newer'}
              aria-label={`${label}, ${text('slots.name', { slot: card.slotId })}`}
              onClick={() => {
                if (empty) onChoose(card);
                else setReplacing(card);
              }}
            >
              {label}
            </button>
          );
        }}
      />
      {replacing && (
        <Confirm
          title={text('slots.replaceTitle', { slot: replacing.slotId })}
          confirm={text('slots.replace')}
          onConfirm={() => {
            onChoose(replacing);
          }}
          onCancel={() => {
            setReplacing(undefined);
          }}
        >
          <p>{text('slots.replaceText')}</p>
        </Confirm>
      )}
    </Screen>
  );
}
