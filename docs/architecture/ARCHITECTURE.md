# Runtime architecture

Planning baseline for [GDD §§18–19](../design/GDD.md). See [decisions](../DECISIONS.md), [wire contracts](DATA_CONTRACTS.md), [system rules](SYSTEMS.md), [packages](../planning/IMPLEMENTATION_PLAN.md) and [verification](../testing/TEST_PLAN.md). All paths below describe the future build. One local client, one running slot, no server, accounts or remote content.

## Dependencies and lifetime

```text
src/app  (composition, route stack, input router, slots, device preferences, SW)
  ├─ src/ui  (React DOM screens, selectors, key/focus hints)
  ├─ src/game/presentation  (Phaser boot/world/preview, pointer bridge, mixer)
  ├─ src/game/persistence   (codec, migration, IndexedDB, file adapter)
  ├─ src/game/content + balance  (compiled catalog, de, typed constants)
  └─ src/game/systems       (session, tick coordinator, domain reducers)
         ├─ ai              (intent, behavior machines, path queue)
         └─ world           (calendar, queries, portals, navgrid)
ai → world → core           (values, contracts, RNG, clock math, command queue)
all adapters → core ports   (no adapter imports another adapter)
scripts → pure modules      tests → subject via public ports
src/assets → build → versioned packs, manifest and public install assets
```

Imports point down. Content and balance import only core types and validation primitives. Inject immutable definitions into systems. Extract shared queries into core/world, prohibit peer reducer imports, enforce import boundaries and cycle checks in lint. Only the coordinator writes GameState. Each phase receives the required slice and returns a checked patch plus facts. Cross-slice operations (transfer, promotion, rewards) commit a single patch after preconditions, with no asynchronous gap. Do not retain references to mutable state in adapters. The headless driver replaces app and supplies the same maps, configuration and ordered commands.

| Writer | Owns | Read boundary |
|---|---|---|
| app | session generation, input sequence, pause leases, slot operation queue, preferences, route/draft | inject ports, dispose as a unit |
| core via coordinator | ordered clock, allocator, named RNG, revision, schedule | replay record, diagnostic hash |
| systems with ai/world | actor transforms, motion and actions, needs, prey, world, NPCs, stock, relations, quests, events, chronicle, gameplay settings | immutable RenderFrame, HudView, durable snapshot and one-shot facts |
| content compiler | definitions, map geometry, de templates, balance and manifest | validated versioned bundle |
| presentation | view poses, textures, camera, FX pools, cosmetic RNG, audio | feedback only, no timers deciding hits |
| ui | focus, drafts, menu navigation, live announcements | subscribe by revision, issue typed intent |
| persistence | envelopes, current/previous pointers, migration backups, slot index | commit result or explicit failure |

```ts
interface Session {
  setLease(change: LeaseChange): Outcome        // host only, synchronous, generation and sequence checked
  settleWrite(result: BarrierReceipt): Outcome  // host only, match generation, revision and operation
  enqueue(input: Envelope): Receipt             // sequence accepted, action still subject to guards
  step(): ReadonlyFrame                         // host only, exactly 50 ms
  transact(intent: ModalEnvelope): Outcome       // boundary, no elapsed time
  view(): HudView                               // stable until publish
  subscribe(onChange: () => void): () => void
  snapshot(reason: SaveReason[]): SnapshotResult // stable, immutable copy or blocked
  dispose(): void
}
interface SlotStore {
  inspect(slot: SlotId): Promise<SlotRead>
  commit(slot: SlotId, expectedRevision: number, data: VerifiedSave): Promise<WriteResult>
}
```

Receipt carries session, sequence and queue status. Outcomes distinguish applied, rejected with locale key, or pending I/O. ReadonlyFrame contains previous/current tick transforms by ID, pose phase, foreground flags, danger geometry and ordered cues. HudView contains named values, thresholds, party and target summaries, slot state and stable panel selectors. Renderers receive narrowed ports without step or storage access.

Boot → validate local manifest/catalog and storage → title/slots → draft or verified load → prepare packs → attach session → play ↔ overlay → dispose. One host owns animation frames. Use one Phaser game per mounted host, switch preview/world scenes, disable independent physics and pause its automatic loop when manually stepping from the host. Prove a single frame driver in K01, alternatively drive the accumulator from Phaser's frame hook alone. React mounts a keyed host once, cleanup aborts loads, unregisters input, visibility, resize and audio, destroys scenes/textures/game and cancels the frame request. Await teardown before recreating a canvas under Strict Mode. Route swaps, load and death retire prior generation callbacks. No save on unmount. Render interpolation uses residual/50 between the last two frames, snaps at discontinuities, never predicts contacts. Publish cached selector snapshots via useSyncExternalStore at 10 Hz for numeric HUD, synchronously for modal, threshold, quest, target or save changes. Feedback keyed by fact ID is consumed once and never replayed on load.

## Time and arbitration

[Clock decision](../adr/0002-time.md) defines calendar and action time. One foreground sample adds min(250 ms, nonnegative elapsed) to the accumulator. Consume at most five complete steps, retain fractional remainder. Drop excess wall time, never jump a scheduled boundary. Log overruns. Pause leases have unique owners even for nested copies of user, dialog, inventory, map, quest, background, death, transition and system panels. Acquire synchronously, settle only an already executing atomic phase/tick, clear queued physical input and held sources, reset accumulator and wall baseline. Resume on explicit foreground acknowledgement with all leases released and keys lifted. Check leases between catch-up ticks. No missed-time simulation on reopening.

App owns lease creation and route drafts. Session mirrors ordered lease tokens and validates the top lease and expected revision before accepting modal input. Invalidate consumed tokens on submit. A matching commit/abort receipt alone settles a write barrier. Replay includes lease changes, input clearing, key release, modal transactions and receipts in sequence at the same activeStep.

Physical input is sampled by app from the DOM alone: keyboard, pointers and clicks. Phaser's own input stays off, because it swallows every tap on the canvas. The stage only converts screen to world through the unshaken camera. A press belongs to the dialog, the screen or the running game on which it began. If something else is open when it ends, it reaches nothing. In the running game it must even end on the same control, because parts of the HUD come up and move under a finger. Once something else lies where a press hit, be it another screen or a control that has just come up, the second half of a double press reaches nothing, and on a new screen neither does a held Enter or Space. Only the stick takes every press. A right click, which some systems report only on release, counts only on the layer where it began. Browsers click only for a finger that is alone, so with several fingers the game sends the clicks itself ([rule](../../src/app/input/presses.ts)). Stamp with next action step, sequence and session, coalesce axes per device per step. Record accepted and rejected commands for replay, including modal order. Menus issue validated zero-duration transactions while owning the top lease (e.g. select answer, move item, save, accept quest). Timed actions close their initiating panel and queue on resume. Background/death preempt all gameplay, nested panels cannot release underlying leases. Sleep and vigil use a dedicated exclusive transition authorized once, paused by higher overlays. See [interaction](../ux/UI_UX_GUIDELINES.md).

```text
step
  drain by sequence → validate phase, costs, authority and ownership
  integrate movement, collisions → update AI intents for subsequent movement
  sweep timed attacks and hunts, apply damage → if dead, halt
  finish uninterrupted interactions and inventory transfers
  reduce facts into quests, rewards and counters
  advance clock → ordered scheduler → integrate needs and decay → if dead, halt
  clean bindings, expire actors, drain scheduled facts → derive views
  publish revision → evaluate stable checkpoint requests
```

Within a phase sort by exact offset, rule priority then numeric instance ID or stable ASCII definition ID. Freeze the start-of-interval rates for integration. Expand sleep into boundary intervals, preserving phase order at each end. Fatal damage locks death immediately, discards uncommitted commands/rewards and pending saves and prevents later callbacks advancing this session. Synchronous fact reduction uses a finite pipeline (domain → objectives → completion → milestones → feedback), no recursive subscriptions. Subsequent intents enter the next boundary. Evaluate transient predicates such as M10 stock at the mutation that satisfies them.

Stream seeds are nonzero uint32 words derived at creation from a recorded seed and four fixed distinct salts via XOR, replace zero by 1. xorshift32 per draw (left 13, unsigned right 17, left 5, truncating to uint32), sample word / 2^32, compare strictly below probability, cumulative weights in ASCII ID order. World owns weather/wind, prey spawn and behavior use prey, schedules and social variation use npc, offers/incidents/events use quest. Draw only for eligible checks, break ties before probability, persist words and next deadlines. UI rolls and cosmetic variation use independent sources. Quantize positions to millionths of a tile at integration boundaries with round-to-nearest, ties toward positive infinity. Use fixed direction tables and integer duration units. Needs are exact multiples of one tick at an hourly rate and portions are whole numbers, so no rate remainder is stored. Only the running hour of starving or resting is carried, in ticks. Compare squared distances and dot products, avoid platform-dependent trig, locale ordering, frame time and object insertion order in decisions. Record balance/catalog revisions and gameplay options with replay fixtures.

## Spatial and asset boundaries

Compile authored [zone data](../design/CONTENT_SPECIFICATION.md) to immutable grids and a small always-resident portal/POI index. On session start decode current zone and shared cat/UI packs, prefetch adjacent packs. Cache compressed assets offline, bound decoded textures to current and next scenes, retain shared atlas references until final release. Spatial hash by tile for nearby actors, broad-phase swept bounds, resolve first solid contact against radius-expanded shapes, slide tangent with bounded iterations. Use deterministic eight-neighbour A* (octile costs 10/14, tie by cost then tile index, no corner cutting), line-of-sight supercover, radius clearance and reachable sockets. Queue repaths on target change or blockage over 0.5 s, at most twice/s per NPC, priority companions then quest then ambient with age tie-break, save logical goal/request order. Abstract inactive actors by schedule, target and ETA. Preserve prey identity and timers.

Portal guard checks crossing direction, party eligibility and reciprocal landing. Acquire transition, prepare destination offscreen, validate legal adjacent landing cells for everyone and reconstruct arrivals before first draw. Commit zone, positions, trail reset and entry fact together. Require leaving destination trigger before reentry. Blend if over 200 ms. Failure leaves party on source walkable side, unlocks retry or return, no phantom discovery. Missing critical packs/invalid catalog block start or transfer with German error and retry. Context loss pauses, rebuilds resources from packs and snaps to authoritative positions. Optional audio failure leaves visual cues. Use local versioned locale keys, escaped text nodes with typed variables, German number/plural formatting only in views. Missing strings fail build. Unknown runtime keys produce safe German fallback and diagnostics.

## Offline and delivery

One normalized Vite base from BASE_PATH (default /, Pages /clan-katzen/). Build all asset, dynamic map, audio, icon and worker URLs relative to that base. Use hash navigation for cold deep links on static hosting. Generate standalone manifest (name, short_name, theme_color, start_url, id, scope, 192/512 and maskable icons) and a versioned precache list from the final artifact. Register base-relative sw.js at base scope in production only. No external runtime dependencies.

Install into an isolated build cache, verify every allowlisted same-origin response, size and digest before declaring offline ready. Failed install drops staging and keeps the previous worker. Cache-first immutable requests, index fallback only for in-scope navigations, no catch-all HTML for missing assets. First controlled reload verifies offline coverage. An update waits and announces availability. Require safe durable save (guest export and confirmation) and user consent before reload. Coordinate all tabs, defer activation while any old session remains active or fails to acknowledge. Quiesce clients, activate verified replacement, confirm control and shell readiness before pruning obsolete **game-owned** caches. Closing all tabs can activate a waiting worker automatically. Separate worker activation from selection of a verified shell. Keep a last-good build pointer, boot that shell on cold start until consent, update the pointer only after candidate smoke and retain prior packs through acknowledgement. Fall back to the old shell on failure. Worker binary rollback is not guaranteed. Never delete IndexedDB. On interrupted transition reopen the last complete version and revalidate the slot. Offer persistent storage after gesture only. Recheck cache completeness after browser eviction and clearly request reconnection if needed. See [delivery constraints](../planning/DEPLOYMENT.md).

## Picture and recovery, as built

One [stage](../../src/game/presentation/stage.ts) lives as long as the page. It sizes its canvas itself, since Phaser's scale manager kept the old size in most turns of a phone. Phaser starts only once there is [room](../../src/game/presentation/room.ts) to draw, twice with WebGL, then with a plain canvas, each try with a time limit. Time comes from the timestamp that the browser gives to each picture. Screens above 110 Hz draw [every second one](../../src/game/presentation/pace.ts).

Work per picture stays small for these reasons. The floor of a zone is painted by [a worker](../../src/game/presentation/world/painter.ts), or by the page if there is none, and goes to the graphics card in pieces. Standing [scenery](../../src/game/presentation/world/scenery.ts) is drawn in rows from [one atlas](../../src/game/presentation/world/atlas.ts). The React display follows one picture after the step, and each part of it renders only when a value of its own changes. The zone behind the [nearest way out](../../src/app/ways-out.ts) is prepared ahead. While the title is shown the page prepares whatever the first picture of a game needs, for at most four milliseconds of each picture, shared between the app and the stage (`Stage.draw(frame, spareMs)`).

An error in rules or view ends the game and leads to a page that loads the last save. Ninety failed pictures in a row, or a graphics card that stays away for five seconds, lead to a fresh start of the page, always through the menu. Until then, and for as long as the card is away, the stage tells the app with every picture (`onLost`), so the rules stand still and nobody can resume unseen. The game stays alive behind that page. If the card comes back late (`onBack`), the page goes away and the game waits in its pause. Menu and creator need no picture and go on without one. An error of the sound silences only the sound, and a boundary in React catches the interface. The history of the browser belongs to [one module](../../src/app/visits.ts): a running game keeps spare entries in it, so the way back acts like Escape.

A connection to IndexedDB can die without an event, mostly while a phone keeps the page in the background. A [read or write](../../src/game/persistence/indexed-db.ts) that gets no answer in ten seconds gives up, closes the connection and lets the next try open a new one. A write aborts its transaction first, so nothing can arrive late. If even the abort stays without an answer for two seconds, the save counts as failed. A transaction that is already being committed cannot be aborted. It gets ten more seconds, and if it still says nothing, a new connection looks whether the save has arrived.

The [guide](../../src/app/guide.ts) leads to the goal of the quest or to the own mark. If a cat can run there in a straight line, that is the way. Otherwise it searches the walkable grid of the zone once and keeps the result until the cat or the goal is on another tile. The arrows point to the farthest corner of that way in a straight line from the cat, and the distance is its length.

## Budgets and observation

Target steady 60 FPS on desktop, tablet and mid-range Android at 20 Hz simulation. Budget p95 step ≤5 ms on reference desktop, ≤10 ms on Android (proposed), cull outside view, pool effects, normally ≤40 active entities (camp 17 cats plus scenery, hunts ≤12 normal prey plus actors), ≤150 visible particles, ≤16 SFX. Track compressed first load ≤15 MB and complete offline cache ≤30 MB per build, including audio. Measure transition latency, frame percentiles, memory trend and bytes per [test plan](../testing/TEST_PLAN.md). Reduce decoration and particles before any impact on cues. Hidden debug build only, isolated saves, controls for day/weather, seed, stock, markers, spawn, quest step, collision/nav and event log. Production strips entry points. Local bounded ring of 128 coded errors with revision, tick, anonymous IDs and corrective action. No names, raw saves, uploads or personal telemetry. Stop on invariant failure, retain last verified slot and offer recovery.
