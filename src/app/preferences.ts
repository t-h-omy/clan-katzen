import { useEffect, useState, useSyncExternalStore } from 'react';
import { DEFAULT_BINDINGS, readBindings } from '../ui/bindings.ts';
import type { Preferences } from '../ui/ports.ts';
import { HOLDS, MOTIONS, SCALES, TRAILS, ZOOMS } from '../ui/ports.ts';

const KEY = 'clan-katzen.preferences';
export const DEFAULT_PREFERENCES: Readonly<Preferences> = {
  scale: 100,
  motion: 'system',
  contrast: false,
  outline: false,
  introSeen: false,
  zoom: 1,
  minimap: true,
  trail: 8,
  awards: true,
  taskFolded: false,
  sprint: 'hold',
  sneak: 'toggle',
  bindings: DEFAULT_BINDINGS,
};

/** Device settings, never part of a save. Every damaged value falls back alone. */
export function readPreferences(stored: string | null): Preferences {
  let value: unknown;
  try {
    value = JSON.parse(stored ?? 'null');
  } catch {
    value = null;
  }
  const found = (typeof value === 'object' && value !== null ? value : {}) as Partial<
    Record<keyof Preferences, unknown>
  >;
  const flag = (key: 'contrast' | 'outline' | 'introSeen' | 'minimap' | 'awards' | 'taskFolded') =>
    typeof found[key] === 'boolean' ? found[key] : DEFAULT_PREFERENCES[key];
  return {
    scale: SCALES.find((scale) => scale === found.scale) ?? DEFAULT_PREFERENCES.scale,
    motion: MOTIONS.find((motion) => motion === found.motion) ?? DEFAULT_PREFERENCES.motion,
    contrast: flag('contrast'),
    outline: flag('outline'),
    introSeen: flag('introSeen'),
    zoom: ZOOMS.find((zoom) => zoom === found.zoom) ?? DEFAULT_PREFERENCES.zoom,
    minimap: flag('minimap'),
    trail: TRAILS.find((trail) => trail === found.trail) ?? DEFAULT_PREFERENCES.trail,
    awards: flag('awards'),
    taskFolded: flag('taskFolded'),
    sprint: HOLDS.find((hold) => hold === found.sprint) ?? DEFAULT_PREFERENCES.sprint,
    sneak: HOLDS.find((hold) => hold === found.sneak) ?? DEFAULT_PREFERENCES.sneak,
    bindings: readBindings(found.bindings),
  };
}

function load(): Preferences {
  try {
    return readPreferences(localStorage.getItem(KEY));
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}
function store(preferences: Preferences): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(preferences));
  } catch {
    // Without storage the settings last until the page closes.
  }
}

const STILL = '(prefers-reduced-motion: reduce)';
const watchMotion = (onChange: () => void) => {
  const query = matchMedia(STILL);
  query.addEventListener('change', onChange);
  return () => {
    query.removeEventListener('change', onChange);
  };
};

export function usePreferences() {
  const [preferences, setPreferences] = useState(load);
  const systemStill = useSyncExternalStore(watchMotion, () => matchMedia(STILL).matches);
  const reduced =
    preferences.motion === 'reduced' || (preferences.motion === 'system' && systemStill);

  useEffect(() => {
    const { style, dataset } = document.documentElement;
    style.setProperty('--scale', String(preferences.scale / 100));
    dataset['contrast'] = preferences.contrast ? 'high' : 'normal';
    dataset['motion'] = reduced ? 'reduced' : 'full';
  }, [preferences.scale, preferences.contrast, reduced]);

  const change = (part: Partial<Preferences>) => {
    const next = { ...preferences, ...part };
    setPreferences(next);
    store(next);
  };
  return { preferences, reduced, change };
}
