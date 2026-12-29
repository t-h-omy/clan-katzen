export const PAUSE_REASONS = [
  'user',
  'dialog',
  'inventory',
  'map',
  'quest',
  'background',
  'death',
  'transition',
  'system',
] as const;
export type PauseReason = (typeof PAUSE_REASONS)[number];

export type LeaseChange =
  { type: 'acquire'; owner: string; reason: PauseReason } | { type: 'release'; owner: string };

/** Play continues only when every owner has released its pause. */
export class Leases {
  private readonly held = new Map<string, PauseReason>();

  apply(change: LeaseChange): boolean {
    if (change.type === 'release') return this.held.delete(change.owner);
    if (this.held.has(change.owner)) return false;
    this.held.set(change.owner, change.reason);
    return true;
  }

  get paused(): boolean {
    return this.held.size > 0;
  }

  /** Most recent owner. Only its dialog may send modal commands. */
  get top(): string | undefined {
    return [...this.held.keys()].at(-1);
  }

  reasons(): PauseReason[] {
    return [...new Set(this.held.values())];
  }
}
