import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { text } from '../game/content/de.ts';
import { CAST_NAMES, PREFIXES } from '../game/content/names.ts';
import type { CreatorDraft } from '../game/core/creator.ts';
import { isDraftChanged, suggestedDraft } from '../game/core/creator.ts';
import type { SlotId } from '../game/core/save.ts';
import type { SoundPlayer } from '../game/core/sound.ts';
import type { SceneFrame } from '../game/core/stage.ts';
import type { GameState } from '../game/core/state.ts';
import { aimOf } from '../ui/aim.ts';
import { brokenStep, Creator } from '../ui/creator/Creator.tsx';
import type { Step, Tab } from '../ui/creator/steps.ts';
import { STEPS } from '../ui/creator/steps.ts';
import { GameScreen } from '../ui/game/GameScreen.tsx';
import { Confirm } from '../ui/parts.tsx';
import { PictureRate } from '../ui/PictureRate.tsx';
import type { Problem, SlotCard } from '../ui/ports.ts';
import { CatArtContext, SoundContext } from '../ui/ports.ts';
import { Credits } from '../ui/start/Credits.tsx';
import { Settings } from '../ui/start/Settings.tsx';
import { SlotChoice, Slots } from '../ui/start/Slots.tsx';
import { FreshStart, Stumble, wordsOf } from '../ui/start/Stumble.tsx';
import type { MenuTarget } from '../ui/start/TitleMenu.tsx';
import { TitleMenu } from '../ui/start/TitleMenu.tsx';
import { useLasting } from '../ui/use-lasting.ts';
import type { CanvasHost, Mount } from './canvas-host.ts';
import { createCatArt, createFrames } from './cat-art.ts';
import { firstState, firstZones, prepareNext, startPlay } from './game.ts';
import { listen } from './input/listen.ts';
import { connectSound } from './input/page-sound.ts';
import { guardPresses } from './input/presses.ts';
import { stepBack } from './input/step-back.ts';
import { holdZoom } from './input/zoom.ts';
import type { PlayOptions, RunningPlay } from './play.ts';
import { usePreferences } from './preferences.ts';
import { createRoll, randomSeed } from './random.ts';
import type { Route } from './routes.ts';
import { download, useSlots } from './slots/use-slots.ts';
import { MENU_SOUND } from './sound-view.ts';
import type { Visits } from './visits.ts';

/** With this in the address the page tells how evenly it draws. */
const RATE = 'bildrate';
const stepOf = (route: Route): Step | undefined => STEPS.find((step) => route === `new/${step}`);

/** A slider that has not moved for so long, and that nobody holds, has found its place. */
const HEARD_MS = 150;

/** Where a route leads right now. A reload keeps neither draft nor running game. */
function resolveRoute(
  route: Route,
  now: { usable: boolean; draft: CreatorDraft; target: boolean; game: boolean },
): Route {
  if (now.game) return 'game';
  if (route === 'game') return 'menu';
  if (route !== 'slots' && !route.startsWith('new/')) return route;
  if (!now.usable) return 'menu';
  const step = stepOf(route);
  if (!step) return route;
  if (!now.target) return 'menu';
  if (step !== 'difficulty' && step !== 'review') return route;
  const broken = brokenStep(now.draft);
  return broken ? `new/${broken}` : route;
}

export function App({
  host,
  sound,
  visits,
}: {
  host: CanvasHost;
  sound: SoundPlayer;
  visits: Visits;
}) {
  const { go, swap, goHome } = visits;
  const stageRef = useRef<HTMLDivElement>(null);
  const [picture, setPicture] = useState<'loading' | 'shown' | 'failed'>('loading');
  /** Why there is no picture. */
  const [pictureFault, setPictureFault] = useState('');
  const [frames] = useState(createFrames);
  const [showsRate] = useState(() => new URLSearchParams(window.location.search).has(RATE));
  const [roll] = useState(() => createRoll(randomSeed()));
  const { preferences, reduced, change } = usePreferences();
  const { mode, store, slots, actions, refresh, playAsGuest, retry } = useSlots();
  /** What the creator has offered by itself. */
  const [offered, setOffered] = useState(() => suggestedDraft(PREFIXES, CAST_NAMES, roll));
  const [draft, setDraft] = useState(offered);
  const [target, setTarget] = useState<SlotCard>();
  const [game, setGame] = useState<RunningPlay>();
  /** What has stopped the last game, and whether the picture itself is broken. */
  const [stumble, setStumble] = useState<{ detail: string; isPicture: boolean }>();
  const activeSlot = useRef<SlotId>(undefined);
  const [cameFrom, setCameFrom] = useState<MenuTarget>();
  const [cancelling, setCancelling] = useState(false);
  const [saving, setSaving] = useState(false);
  /** An answer of the storage is still to come. */
  const [isReading, setReading] = useState(false);
  const isSlow = useLasting(isReading);
  const [problem, setProblem] = useState<Problem>();
  const wanted = useSyncExternalStore(visits.subscribe, visits.route);
  const now = {
    usable: mode !== 'denied',
    draft,
    target: target !== undefined,
    game: game !== undefined,
  };
  /** What the frame loop and the listeners read. */
  const live = useRef({ game, bindings: preferences.bindings, now });
  useEffect(() => {
    live.current = { game, bindings: preferences.bindings, now };
  });
  /** Ends a game in the middle of whatever it was doing. Nobody knows what it would do next. */
  const halt = useCallback((error: unknown, isPicture = false) => {
    live.current.game?.dispose();
    live.current = { ...live.current, game: undefined };
    setGame(undefined);
    setStumble({ detail: wordsOf(error), isPicture });
    if (!isPicture) reportError(error);
  }, []);
  const mountRef = useRef<Mount>(undefined);
  /** The first press happens before the game exists. */
  const lastPointer = useRef('');
  const isPressed = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    const options = { capture: true, passive: true, signal: controller.signal };
    const press = ({ pointerType }: PointerEvent) => {
      lastPointer.current = pointerType;
      isPressed.current = true;
    };
    const release = () => {
      isPressed.current = false;
    };
    window.addEventListener('pointerdown', press, options);
    window.addEventListener('pointerup', release, options);
    window.addEventListener('pointercancel', release, options);
    return () => {
      controller.abort();
    };
  }, []);

  useEffect(
    () =>
      guardPresses((part, x, y) => {
        if (!stageRef.current?.contains(part)) return part?.getAttribute('data-aim') ?? undefined;
        const pos = mountRef.current?.stage?.toWorld(x, y);
        return pos && live.current.game?.aimAt(pos);
      }),
    [],
  );

  useEffect(() => connectSound(sound), [sound]);
  const { volumes } = preferences;
  useEffect(() => {
    sound.setVolumes(volumes);
  }, [sound, volumes]);
  const heard = useRef(volumes);
  // Lets the player hear the new loudness as soon as the slider rests. A finger that only
  // wanted to scroll has put it back by then. Music and wind are heard anyway.
  useEffect(() => {
    const timer = setInterval(() => {
      if (isPressed.current) return;
      clearInterval(timer);
      const { master, effects } = heard.current;
      heard.current = volumes;
      if (volumes.master !== master || volumes.effects !== effects) sound.play('press');
    }, HEARD_MS);
    return () => {
      clearInterval(timer);
    };
  }, [sound, volumes]);
  const isSilent = useSyncExternalStore(sound.subscribe, () => sound.state() === 'failed');
  const soundAccess = useMemo(
    () => ({
      isFailed: isSilent,
      retry: () => {
        sound.retry();
      },
    }),
    [sound, isSilent],
  );

  useEffect(() => {
    const parent = stageRef.current;
    if (!parent) return;
    let active = true;
    let isHeard = true;
    /** Without sound the game still goes on. */
    const hear = (work: () => void) => {
      if (!isHeard) return;
      try {
        work();
      } catch (error) {
        isHeard = false;
        reportError(error);
      }
    };
    const mount = host.mount(parent, {
      onFrame: (now) => {
        const { game: running } = live.current;
        let scene: SceneFrame | undefined;
        try {
          scene = running?.frame(now);
        } catch (error) {
          halt(error);
        }
        mount.stage?.draw(scene);
        if (!running) prepareNext();
        hear(() => {
          sound.show(running?.heard() ?? MENU_SOUND);
        });
        frames.emit(now);
      },
      onStep: (step) => {
        hear(() => {
          sound.step(step);
        });
      },
      onError: reportError,
      // As if the player had left for a moment.
      onLost: () => live.current.game?.leave(),
      onBack: () => live.current.game?.comeBack(),
      onGone: (error) => {
        // Only the picture is broken. Where the rules allow it, not a single step is lost.
        const kept = live.current.game?.save() ?? Promise.resolve();
        void kept.finally(() => {
          halt(error, true);
        });
      },
    });
    mountRef.current = mount;
    mount.opened.then(
      () => {
        if (active) setPicture('shown');
      },
      (error: unknown) => {
        if (!active) return;
        setPicture('failed');
        setPictureFault(wordsOf(error));
      },
    );
    return () => {
      active = false;
      void mount.release();
    };
  }, [host, sound, frames, halt]);

  useEffect(() => {
    if (picture !== 'shown' || slots.kind !== 'ready') return;
    const { last } = slots;
    const zone = last && 'envelope' in last ? last.envelope.payload.player.pos.zone : undefined;
    for (const first of firstZones(zone)) mountRef.current?.stage?.prepare(first);
  }, [picture, slots]);

  const { outline, sprint, sneak, zoom, awards, trail } = preferences;
  const options = useMemo(
    (): PlayOptions => ({ sprint, sneak, zoom, outline, awards, trail, motion: !reduced }),
    [sprint, sneak, zoom, outline, awards, trail, reduced],
  );
  useEffect(() => {
    game?.configure(options);
  }, [game, options]);
  useEffect(() => (game ? listen(game, () => live.current.bindings) : undefined), [game]);
  useEffect(() => (game ? holdZoom() : undefined), [game]);
  const art = useMemo(
    () => createCatArt(frames, { animated: !reduced, outline }),
    [frames, reduced, outline],
  );

  const route = resolveRoute(wanted, now);
  useEffect(() => {
    if (route !== wanted) swap(route);
  }, [route, wanted, swap]);
  useEffect(
    () =>
      visits.watch({
        isPlaying: () => live.current.game !== undefined,
        resolve: (to) => resolveRoute(to, live.current.now),
        onBack: () => {
          if (live.current.game) stepBack(live.current.game);
        },
      }),
    [visits],
  );

  // Another tab may have changed the places since the last look.
  const listsSlots = route === 'menu' || route === 'slots' || route === 'new/slot';
  useEffect(() => {
    if (!listsSlots) return;
    void refresh();
    const look = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', look);
    return () => {
      document.removeEventListener('visibilitychange', look);
    };
  }, [listsSlots, route, refresh]);

  const play = (slotId: SlotId, revision: number, state: GameState) => {
    if (!store) return;
    game?.dispose();
    activeSlot.current = slotId;
    const enter = game ? swap : go;
    const touch = lastPointer.current === 'touch';
    try {
      setGame(startPlay(state, { store, slotId, revision, options, touch, download }));
    } catch (error) {
      halt(error);
      return;
    }
    enter('game');
  };
  const leaveGame = (to: 'menu' | 'slots') => {
    game?.dispose();
    activeSlot.current = undefined;
    setGame(undefined);
    goHome();
    if (to === 'slots') go(to);
  };
  /** The slots screen offers damaged previous generations explicitly. */
  const leaveToSlots = async () => {
    await refresh();
    if (live.current.game === game) leaveGame('slots');
  };
  /** What is in this place right now. Another tab may have played on since it was listed. */
  const read = async (slotId: SlotId) => {
    setReading(true);
    try {
      return await store?.inspect(slotId);
    } catch {
      return undefined;
    } finally {
      setReading(false);
    }
  };
  /** Loads only the save that the death screen has named. */
  const reloadCheckpoint = async (revision: number): Promise<boolean> => {
    const slot = activeSlot.current;
    if (!slot || !game) return false;
    const found = await read(slot);
    if (activeSlot.current !== slot || live.current.game !== game) return false;
    if (found?.status !== 'ready' || found.revision !== revision) return false;
    play(slot, revision, found.envelope.payload);
    return true;
  };
  /** After an error: the same game again from where it has been saved last. */
  const recover = async () => {
    const slot = activeSlot.current;
    const found = slot && (await read(slot));
    setStumble(undefined);
    if (slot && found?.status === 'ready') play(slot, found.revision, found.envelope.payload);
    else go('slots');
  };
  const loading = useRef(false);
  const loadSlot = async ({ slotId, status }: SlotCard) => {
    if (loading.current) return;
    loading.current = true;
    const from = visits.route();
    const found = await read(slotId);
    loading.current = false;
    // Whoever has gone on to something else in the meantime no longer wants this.
    if (live.current.game || visits.route() !== from) return;
    if (found && 'envelope' in found && found.status === status) {
      play(slotId, found.revision, found.envelope.payload);
      return;
    }
    // Only a look at the list can tell what has become of it.
    await refresh();
    go('slots');
  };

  const dropDraft = () => {
    const next = suggestedDraft(PREFIXES, CAST_NAMES, roll);
    setOffered(next);
    setDraft(next);
    setTarget(undefined);
    setProblem(undefined);
    setCancelling(false);
  };
  const leaveCreator = () => {
    dropDraft();
    goHome();
  };
  const cancelCreator = () => {
    if (isDraftChanged(draft, offered)) setCancelling(true);
    else leaveCreator();
  };
  const changeDraft = (part: Partial<CreatorDraft>) => {
    setDraft((now) => ({ ...now, ...part }));
  };

  const begin = async () => {
    if (!store || !target || saving) return;
    setSaving(true);
    try {
      const replaces = target.status !== 'empty';
      const state = firstState(draft);
      const result = await store.create(target.slotId, target.revision, state, replaces);
      if (!result.ok) {
        setProblem(result.problem);
        return;
      }
      dropDraft();
      play(target.slotId, result.revision, result.envelope.payload);
    } catch (error) {
      halt(error);
    } finally {
      setSaving(false);
    }
  };

  /** Here the new game will be written. */
  const beginOn = (card: SlotCard) => {
    setTarget(card);
    setProblem(undefined);
    go('new/cat');
  };
  const select = (entry: MenuTarget) => {
    setCameFrom(entry);
    if (entry === 'continue') {
      if (slots.kind === 'ready' && slots.last) {
        if (slots.last.status === 'previous') go('slots');
        else void loadSlot(slots.last);
      }
    } else if (entry === 'new') {
      // Nobody has to choose a place as long as one is free.
      const free =
        slots.kind === 'ready' ? slots.cards.find(({ status }) => status === 'empty') : undefined;
      if (free) beginOn(free);
      else go('new/slot');
    } else go(entry);
  };

  const step = stepOf(route);
  /** The draft waits for the next time. */
  const back = () => {
    if (step === 'review') swap('new/difficulty');
    else if (step === 'difficulty') swap('new/name');
    else if (step === 'name') swap('new/fur');
    else if (step === 'cat') goHome();
    else swap('new/cat');
  };

  let screen;
  if (stumble?.isPicture) screen = <FreshStart detail={stumble.detail} />;
  else if (game && picture === 'failed') screen = <FreshStart detail={pictureFault} />;
  else if (stumble) {
    screen = (
      <Stumble detail={stumble.detail}>
        <p>{text('stumble.text')}</p>
        <div className="actions">
          <button type="button" className="primary" onClick={() => void recover()}>
            {text('death.load')}
          </button>
          <button
            type="button"
            onClick={() => {
              setStumble(undefined);
            }}
          >
            {text('death.leave')}
          </button>
        </div>
      </Stumble>
    );
  } else if (step && target) {
    screen = (
      <Creator
        step={step}
        draft={draft}
        target={target}
        guest={mode === 'guest'}
        roll={roll}
        saving={saving}
        problem={problem}
        onChange={changeDraft}
        onTab={(tab: Tab) => {
          swap(`new/${tab}`);
        }}
        onStep={(next) => {
          go(`new/${next}`);
        }}
        onBack={back}
        onCancel={cancelCreator}
        onChooseSlot={() => {
          swap('new/slot');
        }}
        onBegin={() => void begin()}
      />
    );
  } else if (route === 'new/slot') {
    screen = (
      <SlotChoice
        slots={slots}
        guest={mode === 'guest'}
        onRetry={retry}
        onChoose={beginOn}
        onCancel={goHome}
      />
    );
  } else if (route === 'slots' && actions) {
    screen = (
      <Slots
        slots={slots}
        actions={actions}
        guest={mode === 'guest'}
        onRetry={retry}
        onLoad={(card) => void loadSlot(card)}
        onBack={goHome}
      />
    );
  } else if (route === 'settings') {
    screen = <Settings preferences={preferences} onChange={change} onBack={goHome} />;
  } else if (route === 'credits') {
    screen = <Credits onBack={goHome} />;
  } else if (route === 'game' && game) {
    screen = (
      <GameScreen
        play={game}
        preferences={preferences}
        onChange={change}
        onLeave={() => {
          leaveGame('menu');
        }}
        onSlots={leaveToSlots}
        onReload={reloadCheckpoint}
      />
    );
  } else {
    screen = (
      <TitleMenu
        slots={slots}
        storage={mode}
        stageFailed={picture === 'failed'}
        introSeen={preferences.introSeen}
        cameFrom={cameFrom}
        onSelect={select}
        onIntroSeen={() => {
          change({ introSeen: true });
        }}
        onGuest={playAsGuest}
        onRetry={retry}
      />
    );
  }

  return (
    <CatArtContext value={art}>
      <SoundContext value={soundAccess}>
        <div
          ref={stageRef}
          className="stage"
          onClick={(event) => {
            const aim = aimOf(event);
            if (aim !== undefined) game?.pointAt(aim);
          }}
        />
        {/* The game waits for the picture, which takes seconds on a slow line. */}
        {game && picture === 'loading' && (
          <p className="stage-note" role="status">
            {text('app.stageLoading')}
          </p>
        )}
        {screen}
        {/* Starts anew with each game, so that it does not count what has been loaded before. */}
        {showsRate && <PictureRate key={game ? 'game' : 'menu'} onFrame={frames.follow} />}
        <p className="wait-note" role="status">
          {isSlow && text('app.wait')}
        </p>
        {cancelling && (
          <Confirm
            title={text('creator.cancelTitle')}
            confirm={text('creator.discard')}
            cancel={text('creator.keep')}
            onConfirm={leaveCreator}
            onCancel={() => {
              setCancelling(false);
            }}
          >
            <p>{text('creator.cancelText')}</p>
          </Confirm>
        )}
      </SoundContext>
    </CatArtContext>
  );
}
