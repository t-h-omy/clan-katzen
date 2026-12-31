import { text } from '../../game/content/de.ts';
import type { DailyReport } from '../../game/core/state.ts';
import { Panel } from './Panel.tsx';
import type { Play } from './port.ts';
import { portionText } from './things.tsx';

const signed = (value: number) => (value > 0 ? `+${String(value)}` : `−${String(-value)}`);

export const reportTitle = ({ day }: DailyReport): string => text('report.day', { day });

/** One finished day of the clan, small enough for a single screen. */
export function DayReport({ report }: { report: DailyReport }) {
  const { incoming, eaten, direct, spoiled, fed, cats, reputationChange } = report;
  const rows = [
    // Companions hunt for the player, and only together they bring it home.
    [text('report.player'), portionText(incoming.player + incoming.companion)],
    [text('report.hunters'), portionText(incoming.npc + incoming.event)],
    incoming.grant > 0 && [text('report.emergency'), portionText(incoming.grant)],
    [text('report.eaten'), portionText(eaten.clan + eaten.player + direct.clan + direct.player)],
    [text('report.spoiled'), portionText(spoiled.pile + spoiled.bag + spoiled.ground)],
    [text('report.fed'), `${String(fed)}/${String(cats)}`],
    reputationChange !== 0 && [text('report.reputation'), signed(reputationChange)],
    [text('report.closing'), portionText(report.closing)],
  ];
  return (
    <dl className="figures day-report">
      {rows
        .filter((row) => row !== false)
        .map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
    </dl>
  );
}

/** The last report again, from the pause menu. */
export function ReportPanel({ play, report }: { play: Play; report: DailyReport }) {
  const close = () => {
    play.close('report');
  };
  return (
    <Panel
      title={reportTitle(report)}
      onClose={close}
      footer={
        <button type="button" data-first-focus="" onClick={close}>
          {text('common.back')}
        </button>
      }
    >
      <DayReport report={report} />
    </Panel>
  );
}
