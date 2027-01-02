import type { CreatorDraft, Roll } from '../../game/core/creator.ts';
import type { Problem, SlotCard } from '../ports.ts';

export const TABS = ['fur', 'face', 'body', 'name'] as const;
/** The first one is enough to begin with. */
export const STEPS = ['cat', ...TABS, 'difficulty', 'review'] as const;
export type Tab = (typeof TABS)[number];
export type Step = (typeof STEPS)[number];

export interface CreatorProps {
  step: Step;
  draft: CreatorDraft;
  target: SlotCard;
  /** Nothing outlasts this page. */
  guest: boolean;
  roll: Roll;
  saving: boolean;
  problem: Problem | undefined;
  onChange: (change: Partial<CreatorDraft>) => void;
  /** Tabs lie next to each other, so they add no step to the history. */
  onTab: (tab: Tab) => void;
  onStep: (step: Step) => void;
  onBack: () => void;
  onCancel: () => void;
  onChooseSlot: () => void;
  onBegin: () => void;
}
