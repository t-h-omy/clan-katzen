import { describe, expect, it } from 'vitest';
import type { Route } from '../../src/app/routes.ts';
import type { Host } from '../../src/app/visits.ts';
import { createVisits } from '../../src/app/visits.ts';

/** A browser that knows its history and nothing else. */
function browser(hash = '#/') {
  const events = new EventTarget();
  const entries: { state: unknown; hash: string }[] = [{ state: null, hash }];
  let index = 0;
  let hasLeft = false;
  /** Traversals come later, one after the other, as in a real browser. */
  const queue: number[] = [];
  const now = () => {
    const entry = entries[index];
    if (!entry) throw new Error('no entry');
    return entry;
  };
  const activation = { isActive: true };
  const page = {
    location: {
      get hash() {
        return now().hash;
      },
    },
    history: {
      get state() {
        return now().state;
      },
      pushState(state: unknown, _title: string, url: string) {
        entries.splice(index + 1);
        entries.push({ state: structuredClone(state), hash: url });
        index += 1;
      },
      replaceState(state: unknown, _title: string, url?: string) {
        entries[index] = { state: structuredClone(state), hash: url ?? now().hash };
      },
      back() {
        queue.push(-1);
      },
    },
    navigator: { userActivation: activation },
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
  };
  const travel = (by: number) => {
    queue.push(by);
    for (let step = queue.shift(); step !== undefined; step = queue.shift()) {
      if (index + step < 0) hasLeft = true;
      else if (index + step < entries.length) {
        index += step;
        events.dispatchEvent(new Event('popstate'));
      }
    }
  };
  return {
    page: page as unknown as Window,
    activation,
    back: () => {
      travel(-1);
    },
    forward: () => {
      travel(1);
    },
    press: (type: 'pointerup' | 'keydown' = 'pointerup') => {
      events.dispatchEvent(new Event(type));
    },
    type(typed: string) {
      entries.splice(index + 1);
      entries.push({ state: null, hash: typed });
      index += 1;
      events.dispatchEvent(new Event('popstate'));
      events.dispatchEvent(new Event('hashchange'));
    },
    hash: () => now().hash,
    length: () => entries.length,
    hasLeft: () => hasLeft,
  };
}

/** The screens with the rules of the app: no game and no draft means the menu. */
function app(hash?: string) {
  const tab = browser(hash);
  const visits = createVisits(tab.page);
  const now = { isPlaying: false, hasDraft: false, isCovered: false, backs: 0 };
  const resolve = (route: Route): Route => {
    if (now.isPlaying) return 'game';
    if (route === 'game' || (route.startsWith('new/') && !now.hasDraft)) return 'menu';
    return route;
  };
  const host: Host = {
    isPlaying: () => now.isPlaying,
    resolve,
    onBack: () => {
      if (now.isPlaying) now.backs += 1;
      else if (now.isCovered) {
        now.isCovered = false;
        visits.goHome();
      } else return false;
      return true;
    },
  };
  const stop = visits.watch(host);
  /** As the effect of the app does. */
  const settle = () => {
    const to = resolve(visits.route());
    if (to !== visits.route()) visits.swap(to);
  };
  return {
    tab,
    visits,
    now,
    stop,
    settle,
    create: () => {
      now.hasDraft = true;
      visits.go('new/cat');
    },
    play: () => {
      now.hasDraft = false;
      now.isPlaying = true;
      visits.go('game');
    },
    leave: () => {
      now.isPlaying = false;
      visits.goHome();
    },
  };
}

describe('the way back through the screens', () => {
  it('leads from page to page and tells everybody who listens', () => {
    const { tab, visits, create } = app();
    const seen: Route[] = [];
    visits.subscribe(() => seen.push(visits.route()));
    // Nobody learns of a change that is none.
    visits.swap('menu');
    create();
    visits.go('new/fur');
    visits.swap('new/name');
    tab.back();
    tab.back();
    expect(seen).toEqual(['new/cat', 'new/fur', 'new/name', 'new/cat', 'menu']);
    expect(tab.hash()).toBe('#/');
    tab.forward();
    expect(visits.route()).toBe('new/cat');
  });

  it('passes over a page that looks the same', () => {
    const { tab, visits, create } = app();
    create();
    visits.go('new/difficulty');
    visits.go('new/review');
    // The button “Zurück”.
    visits.swap('new/difficulty');
    tab.back();
    expect(visits.route()).toBe('new/cat');
  });

  it('leaves the page from the menu, whatever has been shown before', () => {
    const { tab, visits } = app();
    for (const route of ['settings', 'credits', 'settings'] as const) {
      visits.go(route);
      visits.goHome();
    }
    tab.back();
    expect(tab.hasLeft()).toBe(true);
    expect(visits.route()).toBe('menu');
    expect(tab.hash()).toBe('#/');
  });

  it('never comes back to a page from before the last way home', () => {
    const { tab, visits, play, leave } = app('#/slots');
    const seen: Route[] = [];
    visits.subscribe(() => seen.push(visits.route()));
    play();
    leave();
    tab.back();
    expect(seen).toEqual(['game', 'menu']);
    expect(tab.hasLeft()).toBe(true);
    // A tab without anything before this page stays on it, and its address tells what it shows.
    expect(tab.hash()).toBe('#/');
  });

  it('first closes what lies over the menu, and that alone', () => {
    const { tab, visits, now, play } = app();
    visits.go('slots');
    play();
    // An error has ended the game. Its page lies over the menu and has no address of its own.
    Object.assign(now, { isPlaying: false, isCovered: true });
    visits.swap('menu');
    tab.back();
    expect(now.isCovered).toBe(false);
    expect(visits.route()).toBe('menu');
    expect(tab.hash()).toBe('#/');
    expect(tab.hasLeft()).toBe(false);
    tab.back();
    expect(tab.hasLeft()).toBe(true);
    expect(now.backs).toBe(0);
  });

  it('comes home from the saves to the menu', () => {
    const { tab, visits, play, leave } = app();
    play();
    leave();
    visits.go('slots');
    tab.back();
    expect(visits.route()).toBe('menu');
    expect(tab.hasLeft()).toBe(false);
  });

  it('takes an address that somebody has typed as the next page', () => {
    const { tab, visits } = app();
    visits.go('settings');
    tab.type('#/credits');
    expect(visits.route()).toBe('credits');
    tab.back();
    expect(visits.route()).toBe('settings');
    tab.back();
    expect(visits.route()).toBe('menu');
  });

  it('goes on after a reload and ignores what others have left in the history', () => {
    const { tab, visits } = app('#/slots');
    visits.go('settings');
    const again = createVisits(tab.page);
    again.watch({ isPlaying: () => false, resolve: (route) => route, onBack: () => false });
    expect(again.route()).toBe('settings');
    tab.back();
    expect(again.route()).toBe('slots');
    for (const state of [7, 'x', {}, { at: '1', era: 0 }]) {
      const other = browser('#/credits');
      other.page.history.replaceState(state, '');
      expect(createVisits(other.page).route()).toBe('credits');
      expect(other.page.history.state).toEqual({ at: 0, era: 0 });
    }
  });

  it('no longer follows once it has been stopped', () => {
    const { tab, visits, stop } = app();
    visits.go('settings');
    stop();
    tab.back();
    expect(visits.route()).toBe('settings');
  });
});

describe('the way back while a game runs', () => {
  it('never leaves the page as long as somebody plays in between', () => {
    const { tab, now, create, play } = app();
    create();
    play();
    for (let round = 1; round <= 40; round += 1) {
      tab.press(round % 2 ? 'pointerup' : 'keydown');
      tab.back();
      expect(now.backs).toBe(round);
    }
    expect(tab.hasLeft()).toBe(false);
    // The entries do not pile up.
    expect(tab.length()).toBeLessThan(8);
  });

  it.each(['pointerup', 'keydown'] as const)('is enough with %s alone', (type) => {
    const { tab, now, play } = app();
    play();
    for (let round = 1; round <= 10; round += 1) {
      tab.press(type);
      tab.back();
      expect(now.backs).toBe(round);
    }
    expect(tab.hasLeft()).toBe(false);
    // The way forward is no way back.
    tab.press(type);
    tab.back();
    tab.forward();
    expect(now.backs).toBe(11);
  });

  it('takes in several presses in a row', () => {
    const { tab, now, play } = app();
    play();
    tab.press();
    for (let count = 0; count < 4; count += 1) tab.back();
    expect(now.backs).toBe(4);
    expect(tab.hasLeft()).toBe(false);
  });

  it('adds nothing without a press, because browsers pass over such entries', () => {
    const { tab, now, play } = app();
    play();
    const before = tab.length();
    tab.activation.isActive = false;
    tab.press('keydown');
    expect(tab.length()).toBe(before);
    tab.activation.isActive = true;
    tab.back();
    expect(now.backs).toBe(1);
    expect(tab.length()).toBe(before);
    tab.press();
    expect(tab.hash()).toBe('#/game');
    expect(tab.length()).toBeGreaterThan(before);
  });

  it('shows nothing else, whatever address somebody types', () => {
    const { tab, visits, now, play } = app();
    play();
    tab.press();
    tab.type('#/credits');
    expect(visits.route()).toBe('game');
    expect(now.backs).toBe(0);
  });

  it('is an ordinary way again after the game, and the game leaves no trace', () => {
    const { tab, visits, now, create, play, leave } = app();
    create();
    play();
    tab.press();
    tab.back();
    tab.press();
    leave();
    expect(visits.route()).toBe('menu');
    const before = tab.length();
    tab.press();
    expect(tab.length()).toBe(before);
    tab.back();
    expect(now.backs).toBe(1);
    expect(visits.route()).toBe('menu');
    expect(tab.hasLeft()).toBe(true);
  });

  it('a second game is protected as well', () => {
    const { tab, now, play, leave, settle } = app();
    play();
    tab.press();
    leave();
    settle();
    play();
    tab.press();
    tab.back();
    tab.back();
    expect(now.backs).toBe(2);
    expect(tab.hash()).toBe('#/game');
  });
});
