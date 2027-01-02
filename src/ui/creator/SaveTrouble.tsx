import { text } from '../../game/content/de.ts';
import type { Problem } from '../ports.ts';

/** Why the new game could not be written. The draft is still there. */
export function SaveTrouble({
  problem,
  onChooseSlot,
}: {
  problem: Problem | undefined;
  onChooseSlot: () => void;
}) {
  if (!problem) return null;
  return (
    <div className="notice" role="alert">
      <p>{text('creator.saveFailed')}</p>
      <p>{text(`problem.${problem}`)}</p>
      {(problem === 'conflict' || problem === 'occupied') && (
        <button type="button" onClick={onChooseSlot}>
          {text('creator.chooseSlot')}
        </button>
      )}
    </div>
  );
}
