import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { text } from '../game/content/de.ts';
import type { CreatorDraft } from '../game/core/creator.ts';
import { emptyDraft, isDraftChanged } from '../game/core/creator.ts';
import type { SlotId } from '../game/core/save.ts';
import type { SoundPlayer } from '../game/core/sound.ts';
import type { GameState } from '../game/core/state.ts';
import { aimOf } from '../ui/aim.ts';
import type { Step, Tab } from '../ui/creator/Creator.tsx';
import { brokenStep, Creator, STEPS } from '../ui/creator/Creator.tsx';
import { GameScreen } from '../ui/game/GameScreen.tsx';
import { Confirm } from '../ui/parts.tsx';
import type { Problem, SlotCard } from '../ui/ports.ts';
import { CatArtContext, SoundContext } from '../ui/ports.ts';
import { Credits } from '../ui/start/Credits.tsx';
import { Settings } from '../ui/start/Settings.tsx';
import { SlotChoice, Slots } from '../ui/start/Slots.tsx';
import type { MenuTarget } from '../ui/start/TitleMenu.tsx';
import { TitleMenu } from '../ui/start/TitleMenu.tsx';
import type { CanvasHost, Mount } from './canvas-host.ts';
import { createCatArt, createFrames } from './cat-art.ts';
import { firstState, startPlay } from './game.ts';
import { listen } from './input/listen.ts';
import { connectSound } from './input/page-sound.ts';
import { guardPresses } from './input/presses.ts';
import type { PlayOptions, RunningPlay } from './play.ts';
import { usePreferences } from './preferences.ts';
import { createRoll, randomSeed } from './random.ts';
import type { Route } from './routes.ts';
import { go, swap, useRoute } from './routes.ts';
import { download, useSlots } from './slots/use-slots.ts';
import { MENU_SOUND } from './sound-view.ts';

const stepOf = (route: Route): Step | undefined => STEPS.find((step) => route === `new/${step}`);

/** A slider that has not moved for so long, and that nobody holds, has found its place. */
const HEARD_MS = 150;

/**
 * Where a route leads right now. A reload keeps neither draft nor running game. Only its
 * menu ends a game, so the browser's back button cannot lose one.
 */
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
  if (!now.target) return 'new/slot';
  if (step !== 'difficulty' && step !== 'review') return route;
  const broken = brokenStep(now.draft);
  return broken ? `new/${broken}` : route;
}

export function App({ host, sound }: { host: CanvasHost; sound: SoundPlayer }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [picture, setPicture] = useState<'loading' | 'shown' | 'failed'>('loading');
  const [frames] = useState(createFrames);
  const [roll] = useState(() => createRoll(randomSeed()));
  const { preferences, reduced, change } = usePreferences();
  const { mode, store, slots, actions, refresh, playAsGuest, retry } = useSlots();
  const [draft, setDraft] = useState(emptyDraft);
  const [target, setTarget] = useState<SlotCard>();
  const [game, setGame] = useState<RunningPlay>();
  const activeSlot = useRef<SlotId>(undefined);
  const [cameFrom, setCameFrom] = useState<MenuTarget>();
  const [cancelling, setCancelling] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<Problem>();
  const wanted = useRoute();
  /** What the frame loop and the listeners read. */
  const live = useRef({ game, bindings: preferences.bindings });
  useEffect(() => {
    live.current = { game, bindings: preferences.bindings };
  }, [game, preferences.bindings]);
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
    const mount = host.mount(parent, {
      onFrame: (now) => {
        const { game: running } = live.current;
        mount.stage?.draw(running?.frame(now));
        sound.show(running?.heard() ?? MENU_SOUND);
        frames.emit(now);
      },
      onStep: (step) => {
        sound.step(step);
      },
    });
    mountRef.current = mount;
    mount.opened.then(
      () => {
        if (active) setPicture('shown');
      },
      () => {
        if (active) setPicture('failed');
      },
    );
    return () => {
      active = false;
      void mount.release();
    };
  }, [host, sound, frames]);

  const { outline, sprint, sneak, zoom, awards, trail } = preferences;
  const options = useMemo(
    (): PlayOptions => ({ sprint, sneak, zoom, outline, awards, trail, motion: !reduced }),
    [sprint, sneak, zoom, outline, awards, trail, reduced],
  );
  useEffect(() => {
    game?.configure(options);
  }, [game, options]);
  useEffect(() => (game ? listen(game, () => live.current.bindings) : undefined), [game]);
  const art = useMemo(
    () => createCatArt(frames, { animated: !reduced, outline }),
    [frames, reduced, outline],
  );

  const route = resolveRoute(wanted, {
    usable: mode !== 'denied',
    draft,
    target: target !== undefined,
    game: game !== undefined,
  });
  useEffect(() => {
    if (route === wanted) return;
    swap(route);
    game?.back();
  }, [route, wanted, game]);

  // Another tab may have changed the places since the last look.
  const listsSlots = route === 'menu' || route === 'slots' || route === 'new/slot';
  useEffect(() => {
    if (listsSlots) void refresh();
  }, [listsSlots, route, refresh]);

  const play = (slotId: SlotId, revision: number, state: GameState) => {
    if (!store) return;
    game?.dispose();
    activeSlot.current = slotId;
    const touch = lastPointer.current === 'touch';
    setGame(startPlay(state, { store, slotId, revision, options, touch, download }));
    go('game');
  };
  const leaveGame = (to: 'menu' | 'slots') => {
    game?.dispose();
    activeSlot.current = undefined;
    setGame(undefined);
    swap(to);
  };
  /** The slots screen offers damaged previous generations explicitly. */
  const leaveToSlots = async () => {
    await refresh();
    if (live.current.game === game) leaveGame('slots');
  };
  /** Loads only the save that the death screen has named. */
  const reloadCheckpoint = async (revision: number): Promise<boolean> => {
    const slot = activeSlot.current;
    if (!store || !slot || !game) return false;
    const read = await store.inspect(slot);
    if (activeSlot.current !== slot || live.current.game !== game) return false;
    if (read.status !== 'ready' || read.revision !== revision) return false;
    play(slot, revision, read.envelope.payload);
    return true;
  };
  const loadSlot = (card: SlotCard) => {
    if ('envelope' in card) play(card.slotId, card.revision, card.envelope.payload);
    else go('slots');
  };

  const dropDraft = () => {
    setDraft(emptyDraft());
    setTarget(undefined);
    setProblem(undefined);
    setCancelling(false);
  };
  const leaveCreator = () => {
    dropDraft();
    swap('menu');
  };
  const cancelCreator = () => {
    if (isDraftChanged(draft)) setCancelling(true);
    else leaveCreator();
  };
  const changeDraft = (part: Partial<CreatorDraft>) => {
    setDraft((now) => ({ ...now, ...part }));
  };

  const begin = async () => {
    if (!store || !target || saving) return;
    setSaving(true);
    const replaces = target.status !== 'empty';
    const state = firstState(draft);
    const result = await store.create(target.slotId, target.revision, state, replaces);
    setSaving(false);
    if (!result.ok) {
      setProblem(result.problem);
      return;
    }
    dropDraft();
    play(target.slotId, result.revision, result.envelope.payload);
  };

  const select = (entry: MenuTarget) => {
    setCameFrom(entry);
    if (entry === 'continue') {
      if (slots.kind === 'ready' && slots.last) {
        if (slots.last.status === 'previous') go('slots');
        else loadSlot(slots.last);
      }
    } else go(entry === 'new' ? 'new/slot' : entry);
  };
  const toMenu = () => {
    swap('menu');
  };

  const step = stepOf(route);
  const back = () => {
    if (step === 'review') swap('new/difficulty');
    else if (step === 'difficulty') swap('new/name');
    else if (step === 'name') swap('new/fur');
    else swap('new/slot');
  };

  let screen;
  if (step && target) {
    screen = (
      <Creator
        step={step}
        draft={draft}
        target={target}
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
        onChoose={(card) => {
          setTarget(card);
          setProblem(undefined);
          go('new/fur');
        }}
        onCancel={cancelCreator}
      />
    );
  } else if (route === 'slots' && actions) {
    screen = (
      <Slots
        slots={slots}
        actions={actions}
        guest={mode === 'guest'}
        onRetry={retry}
        onLoad={loadSlot}
        onBack={toMenu}
      />
    );
  } else if (route === 'settings') {
    screen = <Settings preferences={preferences} onChange={change} onBack={toMenu} />;
  } else if (route === 'credits') {
    screen = <Credits onBack={toMenu} />;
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
        {game && picture !== 'shown' && (
          <p className="stage-note" role={picture === 'failed' ? 'alert' : 'status'}>
            {text(picture === 'failed' ? 'app.stageFailed' : 'app.stageLoading')}
          </p>
        )}
        {screen}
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
