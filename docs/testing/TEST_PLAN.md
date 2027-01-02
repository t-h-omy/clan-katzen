# Verification contract

These are future checks for [packages](../planning/IMPLEMENTATION_PLAN.md), **not execution results**. Current evidence lives in the [review report](../planning/REVIEW_REPORT.md). Every [GDD §20.3](../design/GDD.md) ID below retains its complete original scenario and expected result. The additional fixtures exercise [system boundaries](../architecture/SYSTEMS.md) and [save contracts](../architecture/DATA_CONTRACTS.md).

## Harness and evidence

Vitest runs pure unit, reducer, schema, spatial and integrated headless scenarios against the production coordinator. Scripted drivers may seed starting fixtures and advance through the real scheduler. Never set the objective under test to complete. Pin content/build revision, seed words, input sequence, action step, calendar tick and gameplay settings. Record ordered facts, per-boundary canonical payload digest, ledger and first divergent field. Compare exact quantized state, excluding only documented metadata, cosmetics and UI preferences. For CC-05 exclude identity too. Use synthetic data only. Browser tests exercise real storage and inputs, including at least one path without state/time hooks. Retain reports, failure seed, replay commands, screenshots and traces by commit. Mark blocked or unavailable explicitly.

## Required matrix

| ID | Fixture and oracle |
|---|---|
| CC-01 | Every option, every mandatory animation in four directions, pairwise and extreme combinations. Compare preview, portrait, native world, HUD and contact sheets. Zero missing layers, wrong eye sides or clipping. |
| CC-02 | Whitespace, empty, controls, markup, digits, 1/2/16/17 letters, umlauts, ß, decomposed Unicode, repeated suffix and Haselpfote. Valid prefix gets one suffix, invalid no write. Test Birkenfeder collision at promotion. |
| CC-03 | Separate rolls, reset, dirty back/cancel, quota on confirm, touch and keyboard. Only intended fields change, slot digest unchanged on failure. |
| CC-04 | Promote, reopen, die, export and reimport. Prefix, appearance, address and both history names stable, currentName matches rank everywhere. |
| CC-05 | Seed 41 with identical mechanical inputs, different optics and rolls. Equal state projection, collisions, rewards and next RNG words. |
| SIM-01 | Twice replay same seed and ordered commands including leases and setting changes, different frame grouping, zoom and viewport. Match hash each boundary, max five catch-up steps. Compare live movement against §5.2 speeds for every mode, injury, cargo count, diagonal and exhaustion. |
| SIM-02 | From D9 21:00 compare awake vs sleep to 06:00, same calendar jobs once except activity-specific rules. No artificial movement. Nine hours sleep costs 13.5 hunger, awake 36 clear. Include nap and transition at 05:59. |
| SIM-03 | Tick 17999→18000 opens D2. Verify midnight, D10/20/30/40 at 22:00, 01:00 same day close, D41 spring, D50 assembly, weather guards and season report. |
| SIM-04 | Nested pause, blur and hidden for two minutes with held axis, cancel and resume. All clocks, decay and inputs frozen/cleared, no catch-up on return. |
| MAP-01 | All 28 ends both solo and two followers. No split, loop or blocked landing. Missing pack aborts atomically. Check clamped edges, marks, ≤6 foreign depth and warp exclusion. |
| MAP-02 | BFS connectivity plus weighted A* with circle clearance from camp to every required neighbour. No diagonal cuts, shortest routes within 20/65 s, four thorn bypasses, den escape, M09 spacing. |
| HUNT-01 | Mouse two tiles away, level 1, clear line and no cover. Against wind crouch 34×0.25×0.7×0.8 = 4.76/s versus sprint 45.696/s in same wind. Check warning at 40/80/100, cover, noise and fleeing birds. |
| HUNT-02 | Sweep across target, exact wall tie, miss, full bag and illegal foreign. Legal attempts cost 10, at most one catch fact and matching item or ground. Verify spawn cooldown, capped refill and quest retries. |
| FOOD-01 | Rabbit 3→eat→drop→recover→deposit 2, one ID and root, split D07 redirect and refusal at full. |
| FOOD-02 | Empty, 39 and 40, partials, direct/priority receipts, 12/18 order, unserved retry, warning and T03 exception. Meal at most once per NPC/day. |
| FOOD-03 | D+2 06:00 removes matching items across bag, ground, party and pile, exact waste once including sleep. |
| FOOD-04 | Companion before/after 08/15, unavailable hunters, rain, weak and emergency thresholds 4/5 missed and 2/3 critical. Verify exact shares, capacity and three-day cooldown. |
| COMBAT-01 | Overlapping frames with same attack ID and simultaneous enemies. One valid target, one cost, correct skill damage, immunity, rolling 500 ms start spacing, retreat and morale. Test 19/20 and predator 24/25 injury transitions, downgrade prevention, night wake, rest versus stock and HP 24 cooldown bypass. |
| COMBAT-02 | Inject genuine would-hit contacts at 49/50/249/250 ms and assisted 289/290. Only half-open windows evade, no credit under unrelated invulnerability. Test virtual strikes, 12/18 costs and blocked roll. |
| COMBAT-03 | Lethal hit and hunger boundary with pending checkpoint. Stop remaining actions immediately. No HP-zero commit, defer unsafe dawn even HP 1/hunger 0. |
| CLAN-01 | Dry 80→44 over 24 h with service isolated, rain →26. Enable two-sector rounds, fresh marks at 75, exceptions and interrupted channel. No excess XP. |
| CLAN-02 | Security 60 and relation −10 give risk 0.34. Test 0.4 boundary, warning, alternative, aggression, ignored six hours, one settlement, clamps and drift. |
| NPC-01 | Off-zone, occupied and injured givers. Call point ≤5 active seconds outside combat, one body, report succeeds. |
| NPC-02 | Follow, shift and story contention, forced suspension, portal, retreat and return. One lease, resumed remaining deadline, no bag loss. |
| NPC-03 | Repeat dialogue day, help and patrol. +1+4+3 hits cap 8, story milestone +5 independent, 13th memory evicts oldest, no repeated gains. |
| QUEST-01 | Replay event ID before and after reload, wrong actor and stale choice. Exactly one objective increment, completion and reward. Test XP caps 34→35, skill threshold 39→40, reputation 29→30, 54→55 and 79→80, negative clamps and daily resets. |
| QUEST-02 | All T01–T08, early and late. First minute of T01 from the title with keys, in landscape and upright: two presses, at most 63 readable words up to the last jump (the note for parents does not count), and less than 5 s of pure play for somebody who knows it. Three misses, lost mouse, full inventory, prior meals, depleted herb spots, fresh marks, held 20:00 vole, spar loss, suffix ties, reload before mandatory watch. End D4 in specified bounds. |
| QUEST-03 | Accept just before cutoff, expire through sleep, unaccepted offers, main retreat. Exactly −1 only accepted failure. Resume main without duplicate grant. |
| QUEST-04 | M03/M11 missed and late, meeting within one day, M06 defeat, retreat and both wins, M09 both routes and interrupted lure. Reach finale without repeated XP. |
| QUEST-05 | Generate cases per [content row](../design/CONTENT_SPECIFICATION.md) for all 12 D, 6 P, 12 E, 11 M. Exercise each choice, failure/expiry where defined, physical reachability, actual dialogue and terminal effects. Test M10 16 before 8 and reverse, exclude aid and reloaded party drops. |
| SAVE-01 | All fields, positions and provenance, export/import/load including migration backup and repeated migration rejection. Equal semantic state and valid checksum. Stress held tutorial drops, 10,000 days, maximal bounded inventory and <5 MB encoded. |
| SAVE-02 | Malformed JSON, 5,000,001 bytes, wrong digest, newer schema, duplicate/dangling IDs, bad rank/geometry, interrupted migration, quota/denied storage. No slot mutation. Check emergency export, guest, local path recovery, previous and both-corrupt routes. |
| SAVE-03 | Commit A after promotion and training, then legal B actions changing time, rewards, binding, stock and RNG then death before another commit. Check failed promotion independently at its barrier. Reload exactly A including unchanged names and appearance and compare next 100 commands with uninterrupted A replay. |
| SAVE-04 | Two same-revision tabs plus blocked transaction, injected abort and tab close. At most one winner, valid previous, no half metadata. Stale receipt cannot release new session. Check 1,799 vs 1,800 outside steps, dirty guard, coalescing, pending-danger release, manual locks, no blur write, before M06/M09 and last-slot fallback. Migrate synthetic legacy address omission to neutral retaining original bytes, fail second step to prove atomic abort. |
| UI-01 | Keyboard, click, pointer cancellation, joystick+sprint+action, hybrid W plus touch, overlays, focus return and remap. No through-click or held-key leak. |
| UI-02 | Every [screen row](../ux/UI_UX_GUIDELINES.md) at sizes and scales below, long names and soft keyboard. No clipped primary content, focus, tells or unreachable action. |
| UI-03 | Reduced motion, contrast, muted audio and instant text. Same action outcomes, warnings readable even after 250 ms frame stall with ≥700 ms visible lead. Skip never answers choices. |
| PWA-01 | Production build under /clan-katzen/, clean install then hard offline reload. Cold traverse nine zones, lessons, audio, slots, import/export. Check icon, scope, fallback, no origin-root or remote requests. |
| PWA-02 | Old valid save, partial install, two open tabs, decline then accept, offline reload, all tabs closed and corrupted new shell. No forced session replacement or data loss. |
| CONTENT-01 | Exact sets, counts, references, nav, schedule, locale variables, assets and rights. Mutate one of each constraint to demand a failing path. Release expects zero invalid, missing, duplicate or unreachable records. |

## Integration and release suites

| ID | Evidence and gate |
|---|---|
| BUILD-01 | Clean checkout under pinned Node/npm, immutable lock install, lint including boundaries, format check, strict typecheck, unit/integration, validate, build both bases and E2E per [delivery plan](../planning/DEPLOYMENT.md). No repeated host after strict remount. |
| SLICE-01 | Execute [first day](../planning/VERTICAL_SLICE.md) with video, fault branches, inputs, saved ledgers and D2 hash. |
| HIST-01 | Every A01–A12 predicate below, at and above threshold including initial A05, reload and replay. Verify one toast at once, opt-out, bounded reports, 12-memory limit, truthful zero-history finale and seamless continuation. |
| RUN-01 | Full scripted integrated campaign seeds 41, 97, 2027, covering every branch collectively. One normal full E2E route, also one hook-free chain from new game through T08, a hunting and border patrol, death and load. One manual full campaign with duration log or open QA item. Continue to D81, no replay of story, personal quests and meetings still work. |
| ART-01 | Compare pose/portrait sheets, UI screenshots, captured motion and silent pass against [inventory](../art/ASSET_MANIFEST.md). Check loop seams, activation denial, attenuation, 16 SFX cap, cue order and reduced motion. |
| BAL-01 | Deterministic economy matrix and measured action/playtest targets below. Record misses as tuning findings, never infer success from config. |
| PERF-01 | Production profiling below. Retain device details, frame/tick percentiles, bytes and long-run memory trace. |
| REL-01 | Walk §21.1 checklist line by line with linked evidence, verify exclusions, no debug tools, external requests or personal telemetry, current docs and credits. Separate authorization and rights review before publishing. |

### Simulation and balance

Run seeds 1–20 for 80 days per policy, 8,000 daily records. Propose spring/summer/autumn/winter standard deliveries 5/3/6/8 before evening, attempt one player withdrawal at 13:00 and 19:00, log actual withdrawals and denials only, no artificial stock reset. Use a headless economy fixture with scripted consumption demand independent of player survival. Separately test real starvation, aid and death through RUN-01. Policies passive zero, standard, strong +10/day relative to standard (also run a separate flat 10/day sensitivity), standard with one rotating hunter absent every third day, standard with forced legal rain and snow sequences. Include ledger attribution for denied deliveries, shortages and emergencies. Record daily input by source, consumption, waste, refusals, every fed flag and nourishment, marker distribution, NPC absences, event starts/outcomes, population and cooldowns. Assert stock opening + accepted inflow − consumption − waste − outgoing = closing per container, including direct service separately. Zero negative values, duplicate reward keys, unexplained balances or permanent deadlocks.

Report rolling 10-day supply in clear spring and winter controls (≥144 of 160 needs, no permanent overflow), rainy/snow and documented absences separately. Reproduce the [audit's recovery fixture](../design/GDD_REVIEW.md) with 0 for three days then 10 and 11. Compare dry/weathered marker runs with no player and 2–3 marks/day, target typical 2–5 weak after several days and assisted mean security ≥60. Record distributions, do not hide failing seeds with averages. Tune only with logged changes and rebaseline.

Observe first-time and practiced runs separately. Target first mouse within three attempts novice and 30 s from instruction practiced, ≥60% hit rate after learning for intentional calm in-cone jumps, zero random misses. Report counts and denominators. Measure solitary fight 15–45 s, predator scene 45–100 s (log defense separately from staging), survivable 2–3 mistakes at full HP, normal task round trip 2–6 min, first tutorial 30–40 min, full story roughly 6–10 h. Record §2 loop timing, friction and missed cues including cold start. Cover all three difficulties and independent assists, no content differences. Time the actual sessions.

### Browser, visual and performance protocol

Run Chromium and Firefox against built assets, WebKit additionally for offline/mobile risk. Use 360×640, 640×360, 800×600, 1280×720 and 1920×1080 at 85/100/125/150%, also 640×276, 740×290 and 780×280 for phones on their side below the address bar, and for the running game windows down to 277×615 and 569×223 as divided screens and enlarged system letters leave them. Cover portrait rotation, safe areas, input emulation, keyboard-only and screen reader for menus/dialogues. Capture fixed-seed day/night, snow, dense trees, threats at all four edges, ceremony, error and full/empty states. Compare same-engine baseline with animations fixed at known phase. Manually review every changed region and motion recording, never auto-approve changed baselines. Measure 44/56 px targets, focus and 4.5:1 / 3:1 contrast. Record physical Android and iOS checks including resume, install, multitouch and audio when available, otherwise unverified. Emulation is separate evidence.

Use ordinary desktop, tablet and mid-range Android, record exact model, browser, OS, power state, pixel ratio and viewport. Warm 30 s then three 120 s captures per camp, full hunt, group combat, gathering and repeated portal route. Report median FPS target 60 on all of them, mid-range Android included (demand of the owner from 2027-01-02, before it was ≥30 there), p50/95/99 frame and step times, missed frames, 20 Hz sim, active count typically ≤40, visible particles ≤150, p95 step ≤5/10 ms desktop/Android, transition blend after 200 ms, save latency and peak heap/textures. Repeat load/dispose 20 times, no retained sessions or unbounded growth. Sum unique transferred compressed initial bytes ≤15 MB and full precache ≤30 MB, verify offline with network disabled. Investigate sustained degradation or threshold miss before release.
