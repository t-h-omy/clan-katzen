import type { SyntheticEvent } from 'react';

const aims = new WeakMap<Event, string>();

/** Tells a click what it is meant for. Only the guard of the presses knows. */
export function setAim(click: Event, aim: string): void {
  aims.set(click, aim);
}

/**
 * What lay under the finger when the press began. The world moves on until the finger lifts.
 * Undefined for assistive technology, which presses in one moment.
 */
export const aimOf = ({ nativeEvent }: SyntheticEvent): string | undefined => aims.get(nativeEvent);
