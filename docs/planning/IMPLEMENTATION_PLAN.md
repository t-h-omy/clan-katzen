# Implementation packages and gates

**Future work only.** [Owner review](STATUS.md) precedes K01. One integrated build following [GDD §20](../design/GDD.md), [trace matrix](../design/GDD_REVIEW.md), [contracts](../architecture/DATA_CONTRACTS.md) and [test matrix](../testing/TEST_PLAN.md). Complete the [polished slice](VERTICAL_SLICE.md) before broadening hunt, combat or narrative. Pull forward only the subsets needed to prove that path. Retain every original phase gate.

## How to execute

Read each row as a reviewable package. Dependencies are transitive. Land in numeric order unless parallel ownership below permits otherwise. Owner paths under src/game unless prefixed src/, tests/, scripts/, public/ or repository file. Each owner supplies typed data, German strings, legal assets, `tests/<suite>/<id>` fixtures and documentation for its scope in the same change. A requirement becomes implemented when integrated and tested only with evidence. Carry actual results and open risks into [status](../IMPLEMENTATION_STATUS.md) and log decisions in [decisions](../DECISIONS.md). No independent demos, invisible cheats, stock placeholder art or unsupported release claims.

Apply the [rights boundary](DEPLOYMENT.md) before any repository or CI exposure. Every merge requires bootstrap and all applicable [delivery checks](DEPLOYMENT.md), no regressions in earlier gates, reviewed diff and real screenshots for UI. Numbered tests name minimum targeted evidence, including subset cases until the full suite owner closes each ID. Never waive full fixtures because a subset passed.

## First playable

| ID | Needs | Owner and deliverable | Acceptance and targeted tests | Excludes |
|---|---|---|---|---|
| K01 | owner gate | root package, exact lock, Vite, strict TS, lint/format configs, src/app host and CI scripts | BUILD-01 clean install, scripts, dual base, mount/dispose and README commands | world and dependencies outside agreed stack |
| K02 | K01 | core, balance, scripts/validate, content types, tests/unit fixtures | SIM-01 replay order, stable IDs, CONTENT-01 bad refs fail, typed creator draft and settings | maps and authored story |
| K03 | K02 | persistence and src/app/slots, dual generations, guest, codec, migration, import/export | SAVE-01, SAVE-02, SAVE-04 synthetic slot, race, corruption, quota and recovery | world triggers |
| K04 | K02 | src/assets/cat, scripts/assets, presentation/preview, palette and provenance ledger | ART-01, CC-01 rig, all choices in idle/walk/crouch, portrait match | non-slice action animation |
| K05 | K03 K04 | src/ui/start, creator, slots, settings, app routing, appearance and name catalogs | CC-02, CC-03, UI-01, UI-02 confirm draft, reload identity and abort safely | warrior promotion |
| K06 | K02 | world/grid, content/zones, scripts/maps, nav, spawns, portal graph and nine greyboxes | MAP-02, CONTENT-01 all required sockets, costs, safe approaches | ambient logic, final scenery |
| K07 | K05 K06 | systems/motion, ai/path, presentation/world, src/ui/hud and map, src/app/input | MAP-01, UI-01, SIM-04 all zones both ways with party fixture, no leaks | quest tracking logic and enemy actions |
| K08 | K07 | world/calendar, systems/needs and settings, scripts/sim, death shell, scheduler saves | SIM-02, SIM-03, SAVE-03 exact sleep order, failure and rollback | production economy and encounters |
| K09 | K08 | systems/food, stock, inventory, supply, herbs, src/ui/bag and day report | FOOD-01–04, BAL-01 80-day economy with scripted inputs and absences, save and death | autonomous agents and live hunt |
| K10 | K09 | systems/quests and identity, ai/mentor, content/T01, A01/A05 predicates, src/ui/dialog, first questbook, tracking and help | QUEST-01, QUEST-02 T01 only, 16 meal records, physical camp and waiting mentor, first report save | general routines and later lessons |
| K11 | K10 | ai/prey, systems/hunt, content/T02–T03 plus complete T04 definition, eligibility and references, presentation/scent and handoff | HUNT-01, HUNT-02, FOOD-01, QUEST-02 first day, missed pounces through deposit, meal, reward and dawn | ambient species and second day play |
| K12 | K11 | presentation/slice, src/assets/slice, src/ui/feedback, tests/e2e/slice | SLICE-01, ART-01, CC-05, SAVE-03 polished path and independent playtest, reload D2 with same state | expansion, public demo or distribution |

Phase 0 closes after K05 with verified toolchain, typed content and save foundation. Phase 1 closes at K07 with 9 greyboxes, collision, touch, camera, map, pause and group portals. Phase 2 closes at K09 with 80-day scheduler/economy evidence, save, sleep and rollback. K10–K12 deliver the early playable portion of phase 3 with deliberately advanced parts of phases 4, 5 and 7. A locked internal fixture may inspect all maps, but the normal slice exposes only its lesson route. No expansion before slice acceptance.

## Full game and release

| ID | Needs | Owner and deliverable | Acceptance and targeted tests | Excludes |
|---|---|---|---|---|
| K13 | K12 | ai/prey, systems/hunt, content/prey, presentation/prey | HUNT-01, HUNT-02, CONTENT-01 eight species, spawn cycles, visibility, wind and assistance | hostile AI |
| K14 | K12 | systems/combat, ai/enemy, content/enemies, treatment, presentation/tells | COMBAT-01–03, BAL-01 all six archetypes, hazards, virtual loss, withdrawal and injury | story staging |
| K15 | K13 K14 | systems/borders and diplomacy, content/E01 and src/ui/border | CLAN-01, CLAN-02 nine marks, negotiation, relation and expiry | general event deck |
| K16 | K15 | ai/npc and follow, systems/party, content/roster and daily lines | NPC-01–03, MAP-01, FOOD-04 all 29 actors, reservations, escort, meal effects and recall | personal story scripts |
| K17 | K16 | systems/events, content/E02–E12, seasonal and incident dialogue | QUEST-05 event cases, NPC-02, BAL-01 all starts, expiry, suspension and scarcity | player task deck |
| K18 | K17 | content/T04–T08, systems/tutorial and progression, src/ui/ceremony | QUEST-02, CC-01–05, SAVE-03 all lessons, choices, rank, vigil, unlock D4 | main story |
| K19 | K17 | content/D01–D12 and P01–P06, systems/offers and patrols | QUEST-03, QUEST-05, NPC-03 every daily and personal chain, caps, expiry and recovery | main story |
| K20 | K18 K19 | src/ui/quest, clan, profile, help, settings and map tracking, content/de checks | UI-01–03, CONTENT-01 full German screens and daily loop, phase 5 gate | ending and full chronicle |
| K21 | K20 | systems/gathering, content/meetings, presentation/clearing | SIM-03, QUEST-04 ritual, truce, absence, late meeting, repeat day 50 | mission-specific outcomes |
| K22 | K21 | content/M01–M05 and systems/story opening | QUEST-04, QUEST-05 all focuses, clues, rescue, Tau alternatives, missed meeting | gate defense |
| K23 | K22 | content/M06–M08 and systems/story conflict | QUEST-04, QUEST-05, COMBAT-02, SAVE-03 safe core, retries, evidence and both peace routes | winter |
| K24 | K23 | content/M09–M11, systems/story winter and endless continuation | QUEST-04, QUEST-05, FOOD-02 lure and fight, independent stock latches, both choices and retained state | historical presentation |
| K25 | K24 | systems/chronicle, content/A01–A12, src/ui/history and finale | HIST-01, RUN-01 achievement backfill from retained facts, complete three seeds and normal E2E, endless continuity | publishing |
| K26 | K25 | src/assets, scripts/assets, presentation/mixer, src/ui tokens, LICENSES.md | ART-01, UI-01–03, PERF-01 production parity, every pack, attribution and screen reviewed | worker activation |
| K27 | K26 | src/app/update, public/ manifest, scripts/precache, worker and deploy checks | PWA-01, PWA-02, BUILD-01 offline subpath, safe update and intact slots | enabling Pages |
| K28 | K27 | tests/release, scripts/sim, docs, CI release evidence | full [matrix](../testing/TEST_PLAN.md), BAL-01, RUN-01, PERF-01, REL-01 and §21 sign-off | rights approval by agents, publication or merge |

Phase 3 closes after K13/K14 with all prey, combat, hazards, healing and escape. Phase 4 closes K17 with living clan, nine markers, all events. Phase 5 closes K20 with complete creator, tutorial, training, D/P catalog, dialogue and progression. Phase 6 closes K25 with campaign alternatives, achievements and continuing calendar. Phase 7 closes K27 with finished visuals, accessible UI, offline and subpath builds. Phase 8 closes K28 only on §21 evidence, explicitly record unmet manual checks and blockers. No known P0/P1 for release.

## Coordination and failure

K03, K04 and K06 can proceed concurrently after K02. K13 and K14 can split after the slice. K18 and K19 can split on fixed quest contracts. Content, tests and art for a package may progress together with named owners. One integrator owns public types, dependencies, shared catalogs, migrations and balance baselines. Serialize schema and numeric changes, review consumers before rebase, re-run dependent fixtures on integration. Reserve register IDs before parallel writing.

On failure stop dependent packages. Save seed, commands, exact tool versions, failing test, screenshot/trace or corrupt synthetic fixture. Reproduce at the last successful gate. Isolate the responsible change, add failing regression, correct it in a focused commit and rerun targeted and upstream suites. Preserve user work and last good slot/cache, never regenerate evidence to mask drift. If blocked by a product choice, log owner, affected packages and recommendation in status, continue independent work only. No silent skip, phase promotion or weakening thresholds.
