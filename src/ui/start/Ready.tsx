import { text } from '../../game/content/de.ts';
import type { SlotId } from '../../game/core/save.ts';
import type { Appearance } from '../../game/core/state.ts';
import { Cat } from '../cat.tsx';
import { Screen } from '../parts.tsx';

/** Stands in for the world until the maps of K06 and K07 exist. */
export function Ready({
  name,
  look,
  slotId,
  onMenu,
}: {
  name: string;
  look: Appearance;
  slotId: SlotId;
  onMenu: () => void;
}) {
  return (
    <Screen
      title={text('game.ready', { name })}
      footer={
        <button type="button" className="primary" onClick={onMenu}>
          {text('common.mainMenu')}
        </button>
      }
    >
      <div className="stage-floor">
        <Cat look={look} moving label={name} />
      </div>
      <p>{text('game.readyText', { slot: slotId })}</p>
    </Screen>
  );
}
