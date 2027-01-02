# Release catalog and validation

[GDD v1.1](GDD.md) is the authoritative source of every table value, named role, text, target and balance constant. The following register binds those tables to [runtime contracts](../architecture/DATA_CONTRACTS.md) and [systems](../architecture/SYSTEMS.md). A row identifies required data and an observable completion condition. All rows use the package and test mapping in the [audit](GDD_REVIEW.md). The [slice](../planning/VERTICAL_SLICE.md) is a subset with an explicit build profile. Never mark missing release records complete.

## Build inputs and ownership

One owner per typed catalog under src/game/content, imported by build validator and frozen by session. Stable English keys, original German values. Closed enums for discriminants and foreign keys, positive integer targets, finite numbers, map positions in local tile units. No executable expressions in data. Schema revision and pack checksum in a generated index.

| Catalog and package owner | Shape and checks |
|---|---|
| balanceConfig K02 then owning domain via coordinated review | table path → value, unit, clock, source section, bounds, profile and override precedence. Golden table for §§3–10, 11, 12, 14, 16, 17 and 19. Every changed number needs rationale, measurement and decision record. |
| zoneDefs, portalDefs, poiDefs, markerDefs, herbSpots K06 | id, labelKey, dimensions, layers, tagged sockets, positions, reciprocal IDs, normal, width, approach/exit, zone ownership, discovery text/icon. Offline pack ID and nav hash. |
| npcDefs K10/K16 | id, affiliation, role, address, nameKey, appearanceRef, character traits, mentor, schedule blocks, locations, bond eligibility, dialogue set, portrait. Verify 16 + 12 + 1 and exclusive leases. |
| preyDefs K11/K13, enemyDefs K14 | id, habitat tags, windows/weights, portions, detection, speed, collision shape, poses, FSM and audio. Enemies require HP, morale policy, attacks with geometry/timings/damage, exit predicate and immunity rules. |
| questDefs K10/K18/K19/K22–K24, eventDefs K17 | typed prerequisites, actor/socket leases, step graph, proof filters, rewards, report target, retry, deadline and cancellation. Event adds scheduler class, priority, cooldown, spawn predicate and expiry effects. |
| dialogueDefs K10 onward, de K05 onward | key, context, speaker, typed variables, priority, pages, choices and next node/effect IDs. No untyped content interpolation. Each package supplies finished strings for its scope. |
| achievementDefs K10 (A01/A05), chronicle and remaining IDs K25 | ID, localized title, fact predicate, one-shot key, milestone presentation. Include hooks with producer packages from K10. |
| appearanceDefs and manifest K04/K26 | map every §19.3 option to [asset keys](../art/ASSET_MANIFEST.md), preview, HUD, slot portrait, rig compatibility and contrast matrix. |

```ts
type Step = {
  id: Id, hintKey: Id, mode: 'all'|'any'|'ordered',
  objectives: Objective[], success: Effect[], retry: RetryPolicy,
  next: Partial<Record<Id, Id>>, leases: SocketOrActorRef[]
}
type Objective = {
  id: Id, proof: Proof, target: number,
  count: 'once'|'distinctTarget'|'portions'|'duration'|'hits',
  since: 'questStart'|'stepStart', sharing: 'exclusive'|'storyAndDaily'
}
type Proof =
  | { kind: 'deposit', actor: 'player'|'party', destination: Id, freshSinceStart: boolean }
  | { kind: 'mark', actor: 'player', allowed: Id[], allowFresh: boolean }
  | { kind: 'inspect', socket: Id, scentMs: number }
  | { kind: 'encounter', encounter: Id, outcome: OutcomeId }
  | { kind: 'choice', node: Id, option: Id }
```

Extend Proof with each physical fact in the register (visit, move, talk, follow, catch, consume, deliver, watch, collect, retreat, dodge, report) and explicit state predicates (stock threshold, eligibility). Effect variants limited to typed transfers, deltas, flags, unlocks, reservations, cues, scene, checkpoint and transition. Validate reachable entry, valid exits, no automatic cycles, choice completeness and all retry paths. Cross-reference objective IDs by definition/step/local key. Derive event ownership from committed facts. Generate positive, wrong-actor/target, duplicate, save-resume, expiry and retry fixtures per node.

## Balance tables to lock

Compare generated fixtures against the exact GDD cells before consuming these normalized rows. Ratios multiply base values, signed counts add once at the named boundary. Missing keys are errors, never default a difficulty or species silently.

| Season | Days mod 40 | Spawn | Afternoon portions Δ | Weather weights clear/cloudy/rain/fog/snow |
|---|---|---|---|---|
| newleaf | 1–10 | 1 | 0 | 45/25/25/5/0 |
| greenleaf | 11–20 | 1.25 | +2 | 55/25/15/5/0 |
| leaffall | 21–30 | 0.85 | −1 | 30/25/25/20/0 |
| leafbare | 31–40 | 0.55 | −3 | 20/25/0/15/40 |

Rain multiplies marker decay by 1.5, trail duration by 0.65 and spawn by 0.8, morning yield −1. Fog multiplies scent radius by 0.8. Snow multiplies marker decay by 1.2 and spawn by 0.85 and adds 0.5 awake hunger/h. No weather damage. No other mechanical modifier for clear/cloudy. Use day-in-cycle = 1 + ((day−1) mod 40).

| Profile | Received damage | Alert | Hunger | NPC yield Δ | Decay | Telegraph | Dodge immunity |
|---|---|---|---|---|---|---|---|
| easy | 0.65 | 0.65 | 0.75 | +2 | 0.75 | 1.25 | 240 ms |
| normal | 1 | 1 | 1 | 0 | 1 | 1 | 200 ms |
| hard | 1.30 | 1.20 | 1.15 | −1 | 1.25 | 0.90 | 200 ms |

Hunt assist ×0.75 alert, aim cap 25° if aim enabled, range +0.25. Combat assist ×1.25 telegraph, cost 12 and 240 ms immunity. Apply alert skill factor 1−0.04×(hunt level−1) before profile and assistance. Keep assists independent of each other and reputation. Tutorial guarantees, NPC demand, objective totals and carry limits cannot change by profile.

| Enemy | HP | Damage | Windup / recovery seconds | Speed | Retreat |
|---|---|---|---|---|---|
| spar | 45 virtual | 10 virtual | 0.75 / 1 | 3.5 | zero or three player hits |
| trespasser | 55 | 10 | 0.65 / 0.8 | 3.8 | ≤12 or zero morale |
| veteran | 75 | 14 | 0.60 / 0.7 | 4 | ≤15 or zero morale |
| stray | 65 | 13 | 0.60 / 0.8 | 4.2 | ≤12 |
| fox | 105 | 24 / 28 leap | 0.9 / 1.1 | 4.6 | ≤25 or M06 dodge path |
| badger | 145 | 30 / 32 area | 1.15 / 1.35 | 2.7 | ≤40 or M09 lure |

## World register

Author hand-built grids with ground, detail, collision, cover, water, foreground, spawnPoints, objects and nav. Four seasonal skins share collision. Each listed edge is bidirectional and unique. IDs for POIs below are in exact §14.1 row order. Spellings and descriptions remain German in de. Parenthetic counts are normal prey caps.

| Zone | Tiles | Edges first listed here | POIs | Species and constraints |
|---|---|---|---|---|
| camp | 48×40 | sand, oak, creek | highRock, leaderDen, warriorDen, apprenticeDen, healerDen, nursery, elderDen, pile, water | none (0), six open dens, gate apron and watch point |
| sand | 64×48 | wind, oak | training, oldStump | mouse, sparrow, shrew (5), lesson path |
| oak | 96×64 | wind, pine, creek, clearing | oldOak, fernGlade, hollowLog | mouse, vole, squirrel, thrush, sparrow, rabbit (12), thorns |
| creek | 80×64 | river, clearing | crossing, featherBank, herbMeadow | vole, thrush, frog (8), dry route |
| river | 80×48 | — | reedBank, gravel | frog, fallback shrew (5), R1 R2 R3 |
| wind | 80×48 | — | gorse, hill | vole, sparrow, rabbit (7), W1 W2 W3, thorns |
| pine | 80×64 | shadow, clearing | foxDen, pineGlade, rootArch | mouse, squirrel, shrew (8), thorns |
| shadow | 80×48 | clearing | darkRoot, marsh | frog, shrew (5), S1 S2 S3, thorns |
| clearing | 64×48 | — | gatheringRock | none (0), four oaks, truce seats and neutral shore |

14 paired edges, 28 portal ends. Validate §3.1 table over sketch, opposing normals, width ≥3, no overlap loops or River–Shadow shortcut, legal group landings and wayfinding. All required targets have a walkable free neighbour within interaction distance. Test no corner cuts and passable detours around four thorn strips, deep water, cliffs, human land, barriers and den. POI radius 6, 9 camp + 18 exterior. No enemy camps. Budget walkable routes from camp at 4.2 tiles/s including portals, ≤84 tiles to direct hunting and ≤273 to farthest border. Own-side spawn sockets, warning line and ≤6 enemy tiles at borders. Test mandatory setpiece paths, concealed spawns and legal respawn on each side.

Four herb triples, proposed spot distribution marigold creek/creek/sand, cobweb pine/oak/oak, yarrow wind/creek/wind, juniper pine/shadow/pine. Twelve distinct safe harvest cells. Moss only D08/T06 in Oak/Creek/Sand, feather only E12/P06 in Creek/Oak. Quest markers and materials have separate namespaces.

Prey portion/radius/flee triples in §6.4 order are mouse 1/4/4.2, vole 1/3.5/4, squirrel 2/5/5.5, thrush 2/5.5/5.5, sparrow 1/5/5.5, rabbit 3/6.5/7, frog 1/3/3.5, shrew 1/3.5/4.5. Mouse and shrew always, vole/squirrel/sparrow day 06–20, rabbit/thrush 05–10 or 16–23, frog rain or 16–23. Winter half rabbit and birds, half frog except none in snow. Mouse weight 2, others 1 before factors. Validate every zone × hour × season × permitted weather, including [Creek exception proposal O1](GDD_REVIEW.md). Enemies spar, trespasser, veteran, stray, fox, badger use all six §8.2 rows and separate encounter variants. Badger alternates frontal 2.1 and radial 2, fox leap strip 3.

## Cast and language

Home IDs in §10.1 order are leader, deputy, healer, birch, reed, amber, fern, ash, thorn, apprentice1, apprentice2, queen, kit1, kit2, elder1, elder2. Check exact names, appearance descriptions, personality and role, including mentor edges player→birch, apprentice1→fern, apprentice2→ash. Kits stay home except kit1 in M04. Other apprentices never promote. Use §10.3 blocks 06/09/12/16/20 per role. Validate all blocks and mapped waypoints, physical bodies in active zones and guaranteed report routes.

| Foreign ID stem | Leader | Deputy | Warrior1 | Warrior2 |
|---|---|---|---|---|
| river | Wellenstern | Kieselfluss | Libellenfeder | Uferfang |
| wind | Ginsterstern | Heideflug | Staubschweif | Himmelslauf |
| shadow | Rabenstern | Nachtfarn | Sumpfdorn | Erlenblick |

Concatenate stem and heading, e.g. windWarrior2. Regular incidents use warriors, deputies only in story and assemblies. wanderer = Tau, grey with white chest, independent neutral actor, M05/M07 and optional later encounters. All 29 have persistent visual keys. Validate namePool against the 24 exact §14.2 prefixes, four suffix triples against §4.2, all supplied and arbitrary legal prefixes against NPC full-name collisions.

Per home NPC require ≥4 distinct everyday, 2 need, 2 season, 4 bond lines (≥192 total) including §14.3 starter pairs in context. Foreign ≥2 everyday each and ≥2 border/assembly per clan (≥30 total), plus seasonal gathering lines (≥2 per season). Include §12.2 canonical tutorial lines and naming announcements. Require distinct assignment, hint and conclusion per M, introduction/success/missed per D and E, full P/T steps, branches and retry/handoff messages. No placeholder, untranslated or markup strings. Default variables currentName, mentorName, clanName, portions, zoneName, seasonName, markerCount, day only. Quest-specific typed additions include apprenticeName and warriorName. Address-sensitive variants or second person, caring tone for children. Validate every combination of address, role, season and choice. Three pages maximum, ceremonies six, 2–4 answers for choices. Skip cannot resolve a required choice.

## Objective register

Each ID retains its GDD title, giver, all intermediate dialogue, effects and ordering. Arrows mean ordered steps, commas within a group mean all required unless alternatives indicated. Use [checkpoint protocol](../architecture/DATA_CONTRACTS.md) and [quest rules](../architecture/SYSTEMS.md). Count progress only within the assigned instance.

| Tutorial · K10–K12 and K18 · QUEST-02 | Proof and checkpoint |
|---|---|
| T01 | Push the ball of moss 3 times → crouch after it for 1 s → jump at it twice → leader confirms apprentice and mentor → pile, healerDen, apprenticeDen → birch, save. Since 2027-01-02 the ball replaces “move 4 s” (GDD, changes after v1.1). Six spots `ball1`–`ball6` in the camp, none behind a wall, one roll per hit. Jumps at it are free and count no miss. Whoever goes straight to the leader ends the play. |
| T02 | Follow birch to Sand → scent activation → crouch 2 s → catch scripted mouse, save first success → birch. Second mouse optional. Initial distance 5, path 6, warning ×0.6, coaching at three misses. |
| T03 | Return → deposit ≥1 → offer priority meal from pile → eat one, drink optional → birch → sleep and save D2. |
| T04 | Catalog K11, encounter K18. Follow to Wind → two distinct marks → foreign scent → peaceful warning to windWarrior2, attack disabled → camp report and save. |
| T05 | Sand with mentor → three spar hits, one clean dodge, retreat to marked area → birch, save. Single cues, wait for input, retry virtual loss. |
| T06 | Healer → Creek marigold and handover → moss to queen and protection line → birch, sleep and save D3. |
| T07 | In any order visit Oak, catch and deposit three new portions, two assigned Wind marks and spar three hits plus dodge. Guaranteed repeatable mouse/vole supply. Leader report → choose one of three names → ceremony, save warrior before watch. |
| T08 | Camp watch from 20:00, observe stars, forest and clan, dawn greeting → normalize, save D4. |

| Main · K22–K24 · QUEST-04 and QUEST-05 | Minimum/target | Proof, alternative and unique result |
|---|---|---|
| M01 | 4/4 | Deputy, choose and complete four portions OR three markers OR two herbs. Record first focus. |
| M02 | 6/7 | Inspect fox and cat traces with scent in Oak, ruined den in Pine, tell healer and leader → cluesFound. |
| M03 | 10/10 | Accompany or meet leader in Clearing, three different represented clans spoken to, peaceful report → gatheringWitnessed and Tau hint. |
| M04 | 12/13 | Queen → Sand trail → reassure kit1 → return together. No combat → kitRescued, queen +4. |
| M05 | 15/16 | Pine Tau conversation (listen/question), two fresh portions OR clear two waypoints → fox account, wandererHelped and method. |
| M06 | 18/19 | Gate consent, deputy, secure both kits at separate points → fox with birch/reed at apron, HP ≤25 OR three genuine dodges plus active help → foxRepelled, safe camp, birch bruised up to three hours or visit. |
| M07 | 21/23 | Inspect one trace per border, Tau at pineGlade, three-way evidence choice with explanation and retry → truthKnown, no relation change. |
| M08 | 26/28 | Talk to both river/wind deputies at neutral shore → cite evidence (+6 both) OR patrol two marks then defend against one Wind incursion (+20 to both marks capped) → peaceApproach. |
| M09 | 31/32 | Three Pine/Shadow traces → fern plus badger ≤40 HP OR lure to three ordered legal sockets 4–7 apart, player at point and badger ≤5, 1.4 s base lure tell → camp, badgerRemoved, Pine +0.15 capped. |
| M10 | 35/37 | Latch pile ≥16 at/after start independently of eight personal portions deposited since start, two weak/assigned marks, two herbs to healer, prepare assembly position → winterReady and supply record. |
| M11 | 40/40+ | Optional Tau, regular or special gathering, factual summary, advice (all relations +10 OR all markers floor 85), return to highRock for honor → finale and continuous endless play. |

Leader opens and receives reports except M11 ceremony. Every M completion gives +5 once. Preserve all meeting and setpiece recovery from §13.3. Campaign narrative follows ecological displacement, evidence and cooperation or border choice without outside knowledge or compulsory moral score.

| Daily · K19 · QUEST-03 and QUEST-05 | Physical proof and report |
|---|---|
| D01 | Deputy, deliver five new portions (winter six). |
| D02 | Deputy, one companion, visit both assigned zones and deliver four portions. |
| D03 | Deputy, three distinct assigned markers in one sector, fresh allowed. |
| D04 | Deputy, investigate active incident and negotiate or defend. |
| D05 | Deputy, observe two entrance points 2 s each. |
| D06 | Healer, hand in two requested bundles. |
| D07 | Assigned elder, give one carried portion using daily receipt rule. |
| D08 | Queen, collect two moss bundles and deposit at nursery. |
| D09 | apprentice2, virtual spar three hits and at least one dodge, repeatable. |
| D10 | fern, visit two specified POIs with 1 s scent at each. |
| D11 | Healer, find injured NPC then escort or report at camp. |
| D12 | amber, catch two different species and deliver ≥3 portions. |

Primary D01–D05, optional D06–D12, return to giver by 05:59. D02 needs available warrior. D04/D11 need corresponding live event. Personal stories K19, QUEST-05, once each, no deadline, reputation ≥55 and bond ≥40. Require P01 birch training visit, reminiscence and catch, P02 amber joint five portions and best record without loss, P03 reed two Shadow scent checks and discussion, P04 healer three distinct herbs, P05 apprentice1 with mentor permission and crouch/jump/dodge demonstrations, P06 elder1 oldStump and Creek plus returned feather. Each ends with conversation, +5 milestone, illustration and history.

| Event · K17 · QUEST-05 | Predicate → resolution / expiry |
|---|---|
| E01 | Separate border scheduler → warn, fight or ignore / 6 h penalty per §9.3. |
| E02 | Low pile → retrieve two-portion Oak drop / 5 h remove unclaimed piece. |
| E03 | Free apprentice1 in Sand → follow trace and escort +4 / 5 h self-return. |
| E04 | Available warrior injured on home side → D11 escort / 6 h returns injured. |
| E05 | Pine fox ready → inspect, warn or repel / 5 h no camp attack. |
| E06 | After M09, Pine/Shadow → repel or distract / 6 h local population −0.1. |
| E07 | First two seasons, Oak/Wind → two additional spawn opportunities through 18:00, no free yield. |
| E08 | Rain and weak border → two markers lose 12 once / notice 4 h. |
| E09 | Stock ≤2 → group in Creek/Pine / 6 h unchanged if ignored. |
| E10 | Clan ≥20 → talk at boundary +3 / 4 h. |
| E11 | Two free warriors, shortage or seeded → hear, mediate +2 each or leave / 4 h. |
| E12 | Clear day Creek → feather and chronicle +2 woods once/day / 6 h. |

Achievement predicates K25, HIST-01, keyed once. A01 first catch, A02 promotion, A03 first successful player patrol, A04 all 16 fed three consecutive days, A05 all nine simultaneously ≥75, A06 three peaceful incursions, A07 eight species, A08 bond ≥70, A09 18 external POIs, A10 M10, A11 first attended regular or story meeting, A12 M11. No power rewards. Test exactly at threshold, one below and replay. A05 is already true at initialization, evaluate immediately and queue presentation with onboarding.

Release validator compares exact ID sets with this register and §19.4, rejects duplicate/dangling refs, wrong roles, unreachable branches/sockets, malformed numbers, missing portraits, timing/cap violations and incomplete de or license records. Require a machine-readable failure path and failing exit status. Passing CONTENT-01 still requires gameplay proofs per ID before release.
