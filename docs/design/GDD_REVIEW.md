# GDD v1.1 requirements audit

[Product authority](GDD.md) remains unchanged. This review maps release requirements, recommends resolutions and distinguishes future measurements from arithmetic. [Systems](../architecture/SYSTEMS.md) and [contracts](../architecture/DATA_CONTRACTS.md) specify technical tie-breaks. [Decision index](../DECISIONS.md) tracks authority. [Review evidence](../planning/REVIEW_REPORT.md) records independent passes.

## Product questions for the owner

Recommendations below are conditional. Record approval or a different choice before implementing the affected behavior. No feature removal, tuning change or rights approval is assumed.

| ID and impact | Conflict and recommended interpretation | Alternative and consequence | Gate |
|---|---|---|---|
| O1 · prey diversity | §6.4 requires ≥2 daytime species except River/Shadow. Creek has only vole at noon in clear weather or winter snow. Recommend adding mouse to own-side Creek **only as a second-species fallback**. Apply the explicit shrew fallback in River despite its habitat cell. | Formally exempt Creek in single-species windows, lowering variety. Raising frog availability conflicts with snow. | K13 CONTENT-01 enumerate windows before release. |
| O2 · tutorial lock (accepted 2026-12-29) | §§3, 6, 12 allow fast reports, a stopped 20:00 clock, full stock, prior meals and missing lesson resources. Recommend guided awake wait to evening after report, no second meal for an already-fed offer, recoverable lesson supply including held-clock vole, surplus spawn limits while time is held and explicit full-hunger eating for space. | Reserve a fixed lesson portion and quest slots, require normal active waiting. More idle time and special inventory handling. | K09–K12 K18 QUEST-02 and SAVE-01 must demonstrate both early and late routes. |
| O3 · refreshed markers | §§9.1, 11.3, 12 and 13 need player proof despite NPC service. Recommend treating assigned physical marks like D03, including T04/T07/M tasks, counting once even at ≥75. Keep XP and praise threshold except first tutorial point. | Reserve quest targets against NPC service and allow assignment only when weak. Held tutorial markers would still need explicit exception. | K15 K18 K19 K22 K23 K24 CLAN-01. |
| O4 · daily events | §§9.3 and 11.2–4 generate morning offers before 08/17 incidents and short-lived injuries, so D04/D11 are ordinarily unavailable at dawn. Recommend reweighting only an **unaccepted** relevant offer at event start, with notice. Expire replacement with event, restore eligible original if still timely. Never displace accepted work. | Preselect conditional morning offers tied to forecast events, risking empty slots or revealing RNG. | K17 K19 QUEST-03 and QUEST-05. |
| O5 · predator encounters | §§8, 9, 13 and 17 permit allied damage that can end predator combat before a third dodge or lure. Recommend distraction-only companion during M09 lure, keep M06 damage and genuine dodge option, measure whole scene and combat separately before changing cadence. | Tune combat after measured playtests and approval. Forcing minimum duration would undermine skill and retreat. | K14 K23 K24 BAL-01 COMBAT-02. |

O1 blocks the full species validator until chosen. O2 affects the first playable. The rest concern later expansion. Publication separately requires owner authorization and rights clearance under [delivery](../planning/DEPLOYMENT.md). No rights are inferred from the repository being accessible.

## Technical dispositions and scenario constraints

| Source | Disposition and rationale |
|---|---|
| §§1–3, 12–13 | Three lesson days plus D4–40 inclusive = 37 more. Treat tutorial delays as held play, calendar only rolls on two explicit sleeps and vigil. Absolute world day remains the sole calendar. M11 may finish later, never gate the next season on story. |
| §§2–3, 15, 19 | Paused panels must accept choices and transfers. Use zero-time validated transactions and separate active and calendar counters. Entry grace and visual hitstop never change physics. The zone table governs graph edges. |
| §§4, 10, 12, 14, 19 | Add address, validated preview, unique suffixes and dynamic name resolution. Repeated pfote rejected after stripping once, avoiding ambiguous double suffix. Default text variables exclude tutorial names, use typed quest extensions. Tau has no clan enum value, so store a separate neutral variant. Use true countered attack IDs as deflections without a new action. |
| §§6–7, 9–12 | A cat assigned to mentor/follower duty cannot hunt at the same time. Rotate eligible substitutes before departure, record lost shares. Schedule healer gathering just before the 16:00 treatment so a same-day restock can be used. Initialize nourishment full to avoid artificial weakness. D07 splits preserve root and expiry. P06 old stump resolves to Sand's named stump. |
| §§7–8, 17–19 | Treat danger as including unavoidable starvation. Reject unstable saves, protect previous generation. Resolve short windows by splitting continuous sweeps at exact contacts. Every attack gets anticipatory direction cue independent of display. Sparring uses virtual hit facts. |
| §§9–13 | Mandatory quest bindings take precedence over routine. Pause event deadlines or cancel safely, restore affected assignments without penalty. Personal chains outside daily cap with no expiring deadline. Never count unrelated NPC progress. On O4 accepted matching event task, incident expiry closes an unmet objective once, preserve completed proof for report through 05:59. |
| §§13–14 | M03/M11 special fallback within one day, regular +2 only at regular opening. M10 latch current ≥16 at activation or later separately from delivered count. All markers start 80 so A05 already true. Evaluate once at initialization, queue toast without blocking. |
| §§15–18 | Creator storage failure retains draft, distinct explicitly selected guest mode uses in-memory rollback. Reduced motion changes spectacle only. 25 named SFX exceed minimum 24, deliver all. |
| §§19–21 and master prompt | Use GDD stack with reviewed version lines. K01–K12 retain phase 0–2 gates and bring forward parts of later phases for the first polished path. Later packages still close full phase gates. Status and decision files linked from the docs hub reconcile §20.1 with existing repository conventions. |

## Numeric audit

- 1.6 game minutes/s × 0.05 s = 0.08 minute/tick. Hour 750 ticks, day 18,000 ticks = 900 s. 06→20 takes 10,500 ticks = 8:45, 06→22 takes 12,000 = 10:00. Three early evenings about 26.25 min plus vigil and interaction time. Forty days with 16 waking hours give 400 active minutes (6 h 40), continuous play 600 min. The §2 11–15 min loop and §17 duration targets depend on sleep, menus and learning. Use separate active and wall logs.
- Weather vectors sum to 100 each. A clear normal 16 h awake and 8 h asleep costs 16×4 + 8×1.5 = 76 hunger, full snowy day with same sleep 84. Two portions give 80 before clipping. Eight sleeping hours restore 104 energy versus 80 spent. Max stamina 108 at combat 5. Level 5 requires at least ceil(320/35) = 10 earning days. Check difficulty factors before rounding positive damage. Easy 28→18, hard 32→42, so three hard hits are not a normal-mode survival test.
- Home roster 16 plus player. Five priority and eleven others, 16+2=18 daily. 24/18 = 1.33 days. Dry normal daily NPC yields by season 13/15/12/10 imply maintenance contributions 5/3/6/8 before losses. Rain costs one morning portion. Winter snow also reduces spawn to 0.7×0.55×0.85 = 0.32725 per attempt at full population. At 0.35 population this is ≈0.115. D01 winter six does not guarantee break-even. Tutorial ideal 9+8 does not cover 16+2 alone.
- Three dry no-delivery days from 20 with two daily player meals leave 20−3×5 = 5 before spoilage. Two more days at five **maintain** 5. To return to ≥16 need ≥21 total deposited over those two days, e.g. 10 then 11, and room at delivery. Track spoilage, caps and absences. Use these as BAL-01 controls.
- 9 markers lose 9×36 = 324/day dry. An isolated 10-day hourly calculation with two weakest distinct-sector services at 07/17, weakest-first player marks at 18, no intruders, tie by array order, gives day-10 mean raw freshness 35.56/57.50/63.33 at 0/2/3 player marks and 5/1/0 weak. This approximates security before sector rounding. Two marks can miss 60. Retain tuning, measure all seeds including weather.
- M06 fox threshold requires 80 damage. At 8 per companion every 1.25 s, ideal first dual strike 0.45 s, fifth at 5.45 s. Badger requires 105, one companion needs 14 hits (16.7 s). Solo claw at 14 takes four hits to rout a 55→12 intruder. These are lower bounds under continuous contact. Measure maneuvering and warning time as well as damage rates.
- Map and asset checks give 14 distinct reciprocal edges, 28 ends, 27 POIs, 12 herb spots, seven positive caps summing to 50. 16+12+1 = 29 NPCs. 8+11+12+6 = 37 quest definitions, 12 event templates including separately scheduled E01 and 12 achievements. Base cat poses sum to 56 × 4 = 224. See [production register](../art/ASSET_MANIFEST.md).

## Requirements trace

Read each [GDD section](GDD.md) including all its bullets, tables and code contracts under the given system ID. Package references point to [implementation owners](../planning/IMPLEMENTATION_PLAN.md), test references to the [matrix](../testing/TEST_PLAN.md). Individual catalog entries inherit the row for their definition and the explicit proof in the [content register](CONTENT_SPECIFICATION.md). Completion requires every associated gate.

| Sections | System ID | Acceptance subject | Packages | Tests |
|---|---|---|---|---|
| 1, 1.1 | VISION | single apprentice to endless warrior, belonging | K12 K25 | SLICE-01 RUN-01 |
| 1.2 | PILLARS | control one cat, skill, visible persistent consequences | K12 K16 K28 | SLICE-01 RUN-01 REL-01 |
| 1.3, 1.4 | TONE | child-safe tone, references and exclusions | K20 K26 K28 | ART-01 REL-01 |
| 1.5 | RIGHTS | alternate timeline, law, original assets, clearance | K01 K15 K21 K26 K28 | CONTENT-01 REL-01 |
| 1.6 | SCOPE | required counts and explicit non-goals | K02 K25 K28 | CONTENT-01 RUN-01 REL-01 |
| 2, 2.1, 2.2 | LOOPS | moment, hunt, day, season, campaign and sample patrol | K12 K19 K25 K28 | SLICE-01 BAL-01 RUN-01 |
| 2.3 | FREEDOM | voluntary tasks, independent reactions and pauses | K07 K17 K19 | SIM-04 QUEST-03 QUEST-05 |
| 3, 3.1 | WORLD | nine zones, passages, borders, distance and safety | K06 K07 K23 | MAP-01 MAP-02 QUEST-04 |
| 3.2 | ROUTE | discovery, minimap, navigation and tracking | K07 K20 | MAP-02 UI-01 UI-02 |
| 3.3 | CLOCK | 06:00, sleep, hold, scheduled assemblies | K08 K18 K21 | SIM-02 SIM-03 QUEST-02 |
| 3.4 | WEATHER | four seasons, five weather states and modifiers | K08 K13 K15 K26 | SIM-03 CLAN-01 BAL-01 ART-01 |
| 4, 4.1, 4.1.1 | LOOK | full cosmetic set and masks | K04 K05 K26 | CC-01 CC-05 |
| 4.1.2 | NAME | normalization, Unicode and collisions | K05 K18 | CC-02 CC-04 |
| 4.1.3 | DRAFT | preview, rolls, touch, confirm, abort and error | K04 K05 | CC-01 CC-03 UI-02 |
| 4.1.4 | IDENTITY | all views, persistence and RNG independence | K03 K05 K18 K25 | CC-04 CC-05 |
| 4.2 | RANK | name derivation, ceremony and rank | K18 | CC-04 QUEST-02 |
| 4.3 | GROWTH | thresholds, caps, reputation and bonuses | K10 K11 K14 K15 K18 K19 | QUEST-01 QUEST-02 NPC-03 BAL-01 |
| 5, 5.1 | INPUT | keyboard, mouse, remap, portrait and hybrid | K07 K20 | UI-01 UI-02 |
| 5.2 | MOVE | speeds, exhaustion, stamina and collision | K07 K08 K09 | MAP-02 SIM-04 BAL-01 |
| 5.3 | FOCUS | target precedence and attack routing | K07 K11 K14 | UI-01 HUNT-02 COMBAT-01 |
| 5.4 | CAMERA | zoom, occlusion, follow and threat coverage | K07 K14 K26 | UI-02 UI-03 ART-01 |
| 6, 6.1 | SCENT | trails, wind, selection and return | K11 K13 | HUNT-01 SLICE-01 |
| 6.2 | ALERT | perception, escape and cover | K11 K13 | HUNT-01 HUNT-02 |
| 6.3 | POUNCE | continuous contact, aim, recovery and reward | K11 K13 | HUNT-02 QUEST-01 |
| 6.4 | SPECIES | eight habitat and activity rows | K13 | CONTENT-01 HUNT-01 |
| 6.5 | POPULATION | stocks, timers, legal spawns and refill | K13 K16 | HUNT-02 BAL-01 |
| 6.6 | CARRY | pieces, portions, herbs and drops | K09 K11 | FOOD-01 FOOD-03 |
| 6.7 | PILE | capacity, meal priorities, forecast and economy | K09 K16 K19 | FOOD-01 FOOD-02 FOOD-03 FOOD-04 BAL-01 |
| 7 | NEEDS | HP, stamina, hunger, energy, warnings and water | K08 K14 | SIM-02 COMBAT-03 BAL-01 |
| 7.1 | HEAL | injury, stock, cooldown and treatment | K09 K14 K16 | COMBAT-01 NPC-01 BAL-01 |
| 7.2 | DEATH | immediate freeze and exact recovery | K03 K08 K14 | COMBAT-03 SAVE-03 |
| 8, 8.1 | STRIKE | timing, buffers, immunity and telegraphs | K14 | COMBAT-01 COMBAT-02 UI-03 |
| 8.2 | ENEMY | six archetypes, morale, token and retreat | K14 K23 K24 | COMBAT-01 COMBAT-02 QUEST-04 |
| 8.3 | HAZARD | water, thorns, fox and badger rules | K06 K14 K17 | MAP-02 COMBAT-03 QUEST-05 |
| 9, 9.1 | MARK | decay, renewal, sectors and patrol service | K15 | CLAN-01 BAL-01 |
| 9.2 | DIPLOMACY | relations, costs, settlement and drift | K15 K21 | CLAN-02 QUEST-04 |
| 9.3 | INCURSION | risk, negotiation and ignore | K15 K17 | CLAN-02 QUEST-05 |
| 9.4 | PATROL | routes, companions, hunting bonus and report | K16 K19 | MAP-01 NPC-02 QUEST-05 |
| 10, 10.1, 10.2 | CAST | home roster, visitors and Tau | K10 K16 K21 | CONTENT-01 NPC-01 RUN-01 |
| 10.3 | ROUTINE | role plans, binding priority, paths and recall | K16 | MAP-02 NPC-01 NPC-02 |
| 10.4 | BOND | talk, memory, friendship and followers | K16 K20 | NPC-03 CONTENT-01 |
| 10.5 | PERSONAL | P01–P06, eligibility and stills | K19 K26 | QUEST-05 ART-01 |
| 11, 11.1 | QUEST | state, atomic facts and retry | K10 | QUEST-01 |
| 11.2, 11.3 | DAILY | offers, D01–D12, cap and deadlines | K19 | QUEST-03 QUEST-05 |
| 11.4 | EVENT | E01–E12, weights, cooldowns and conflicts | K15 K17 | CLAN-02 NPC-02 QUEST-05 |
| 12, 12.1 | TRAIN | T01–T08, handoff and anti-locks | K10 K11 K12 K18 | QUEST-02 SLICE-01 |
| 12.2 | LESSON | canonical lines, ceremony and feedback | K10 K11 K18 K26 | CONTENT-01 QUEST-02 ART-01 |
| 13, 13.1 | STORY | evidence, seasonal arc and both resolutions | K22 K23 K24 | RUN-01 |
| 13.2 | MAIN | M01–M11 dates, proof and outcomes | K22 K23 K24 | QUEST-05 RUN-01 |
| 13.3 | SCENE | recovery, lures, missed meetings and facts | K21 K22 K23 K24 | QUEST-04 SAVE-03 |
| 13.4 | MEET | recurring gathering, guests, news and enforced peace | K21 | SIM-03 QUEST-04 |
| 13.5 | ENDLESS | ongoing simulation and personal stories | K24 K25 | HIST-01 RUN-01 |
| 14, 14.1 | PLACES | herbs, quest objects, POIs and bundles | K06 K09 K19 | CONTENT-01 MAP-02 QUEST-05 |
| 14.2 | PREFIX | exact pool and free names | K05 | CC-02 CONTENT-01 |
| 14.3 | TEXT | library, context, variables and skip | K10 K16 K20 K24 | CONTENT-01 UI-03 QUEST-05 |
| 14.4 | HISTORY | A01–A12, firsts, reports and statistics | K10 K25 | HIST-01 |
| 15, 15.1 | ROUTES | shell, slots, overlays and navigation | K03 K05 K20 | UI-01 SAVE-02 SAVE-04 |
| 15.2 | HUD | status, prompts, threats and hints | K07 K12 K20 | UI-02 UI-03 |
| 15.3 | SCREENS | screen inventory and actions | K05 K12 K20 K25 | UI-01 UI-02 RUN-01 |
| 15.4 | RESPONSE | labels, authoritative feedback and priority | K12 K20 K26 | SLICE-01 UI-03 ART-01 |
| 15.5 | ACCESS | sizes, focus, motion, alternatives and background | K05 K07 K20 K26 | UI-01 UI-02 UI-03 SIM-04 |
| 16, 16.1 | STYLE | scale, colors, layering and lighting | K04 K12 K26 | CC-01 ART-01 |
| 16.2 | ASSETS | all quantities, attribution and pipeline | K04 K26 | ART-01 CONTENT-01 REL-01 |
| 16.3 | JUICE | moment timings, poses, limit and reduced motion | K12 K14 K18 K26 | ART-01 UI-03 PERF-01 |
| 16.4 | SOUND | original loops, cues, autoplay and mixer | K12 K26 K27 | ART-01 PWA-01 |
| 17, 17.1 | PROFILE | three profiles, assists and switches | K02 K08 K13 K14 K20 | HUNT-01 COMBAT-02 BAL-01 |
| 17.2 | RESCUE | emergencies, starvation and safe recovery | K08 K09 K13 K16 | FOOD-04 SAVE-02 COMBAT-03 |
| 17.3 | TUNING | metrics, seasonal flows and playtests | K09 K12 K17 K28 | BAL-01 RUN-01 |
| 18, 18.1 | SLOT | triggers, safety and transactions | K03 K08 K18 K23 K24 | SAVE-04 COMBAT-03 |
| 18.2 | ROLLBACK | backup, validation, guest and failure | K03 K08 K27 | SAVE-01 SAVE-02 SAVE-03 PWA-02 |
| 18.3 | SNAPSHOT | all persistent data, derived state and input reset | K03 K08 K25 | SAVE-01 SAVE-03 SIM-01 |
| 19, 19.1 | STACK | ports, scripts, build, offline, subpath and subscriptions | K01 K02 K27 | BUILD-01 PWA-01 PWA-02 |
| 19.2 | STEP | cadence, RNG, priorities and skipped intervals | K02 K08 | SIM-01 SIM-02 SIM-03 SIM-04 |
| 19.3 | SCHEMA | complete types, value checks, state and events | K02 K03 K10 | CONTENT-01 SAVE-01 QUEST-01 |
| 19.4 | PACKS | compiled catalogs, nav, assets and localization | K02 K06 K20 K26 | CONTENT-01 MAP-02 |
| 19.5 | PERF | frame, cache, visibility and diagnostics | K12 K26 K27 K28 | PERF-01 REL-01 |
| 20, 20.1 | PROCESS | shared contracts, tracking, review and decisions | K01 K28 | BUILD-01 REL-01 |
| 20.2 | GATES | phase evidence and integrated build | K01 K12 K28 | BUILD-01 SLICE-01 REL-01 |
| 20.3 | MATRIX | 40 required IDs plus full journeys | K28 | RUN-01 REL-01 |
| 21, 21.1 | RELEASE | every checklist item and evidence | K28 | REL-01 |
| 21.2 | SOURCES | orientation only, provenance and clearance | K26 K28 | ART-01 REL-01 |
| 21.3 | BASELINE | scope, authority and unmeasured assumptions | K28 | REL-01 |
