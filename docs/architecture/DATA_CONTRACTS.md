# Contracts and persistence

[GDD §19.3](../design/GDD.md) is the normative minimum TypeScript declaration set, including literal unions, fields and optionality. Import it intact into the future core contract module, extend as below, verify every field against a strict runtime decoder. These are design sketches. See [runtime](ARCHITECTURE.md), [rules](SYSTEMS.md), [catalog](../design/CONTENT_SPECIFICATION.md), [storage decision](../adr/0003-saves.md) and [fault cases](../testing/TEST_PLAN.md).

## Keys, authority and bounds

Separate branded definition keys by family (zone, npc, species, marker, quest, objective, line, asset). Resolve within a family, qualify generic references e.g. zone:wind versus clan:wind. Keep GDD spelling and case. Stable singleton player and named NPCs use their definition IDs. Allocate runtime IDs as kind/nextId or defId/day/nextId for repeat quests. nextId increases across **all** instance, fact, item and attack allocations in the saved timeline. Restore on rollback, fence stale external callbacks by session generation. Never reuse consumed live IDs. Validate unique identity, typed inbound references, owned records, monotone counters, finite safe integers for counts/ticks and bounded arrays before accepting state.

```ts
type ForeignClan = Exclude<ClanId, 'thunder'>
type SlotId = 1 | 2 | 3
type Address = 'female' | 'male' | 'neutral'
type Herb = 'marigold' | 'cobweb' | 'yarrow' | 'juniper'
type HerbItem = { id: Id, kind: Herb, spotId: Id, gatheredTick: number }
type MemoryEntry = { day: number, eventId: Id, result: Id, intensity: number }
type GameplaySettings = {
  difficulty: 'easy' | 'normal' | 'hard', huntAssist: boolean,
  combatAssist: boolean, aimAssist: boolean
}
type Scheduled = {
  id: Id, atTick: number, kind: ScheduleKind, owner: Id, priority: number
}
type Duty = { npc: Id, shift: 'morning'|'afternoon', share: number, departed: boolean }
type Demand = { meal?: { tick: number, itemId: Id } }
type PreySource = 'npc' | 'player' | 'companion' | 'event' | 'grant'
type DailyLedger = {
  opening: number, incoming: Record<PreySource, number>,
  eaten: { clan: number, player: number }, direct: { clan: number, player: number },
  spoiled: { pile: number, bag: number, ground: number },
  refused: number, reputation: number, breach: boolean, helped: number
}
type DailyReport = Omit<DailyLedger, 'reputation'|'breach'|'helped'> & {
  day: number, closing: number, cats: number, fed: number, reputationChange: number
}
type ScheduleState = {
  due: Scheduled[], lastBoundary: number, departures: Duty[],
  needs: Record<Id, Demand>, emergencyDay?: number, lastRationDay?: number,
  daily: DailyLedger
}
type TutorialState = {
  stage: TutorialId | 'done', clockHeld: boolean, misses: number, preyAtStep: number,
  offeredNames: string[], scores: Record<'hunt'|'combat'|'loyalty', number>,
  watches: Id[], grantApplied: boolean
}
type StatsState = {
  totals: Record<CounterKey, number>, firsts: Partial<Record<CounterKey, number>>,
  patrols: Record<PatrolKind, number>, species: PreyKind[], fedStreak: number,
  supportedNpcIds: Id[], skillUses: Record<'hunt'|'combat'|'woods', number>
}
type ChronicleState = {
  milestones: Record<Id, Milestone>, achievements: { id: AchievementId, day: number }[],
  reports: DailyReport[], seasonToDate: SeasonSummary
}
type EventState = {
  border?: Incident, ambient?: Incident, story?: SceneStep,
  cooldownDay: Partial<Record<EventDefId, number>>, startsToday: number
}
type WandererState = Omit<NpcState, 'clan'> & { affiliation: 'neutral' }
type ZoneState = {
  population: number, visited: boolean, prey: PreyActor[], ground: GroundItem[],
  nextRefillStep: number, spawnProgress: number, actors: ActorPlan[],
  spots: SpotState[], scents: Trail[], reservedSockets: Id[]
}
type WorldState = {
  wanderer: WandererState, zones: Record<ZoneId, ZoneState>, discoveries: Id[], knownEdges: Id[],
  companions: Companion[], questItems: QuestItem[], target?: MapTarget,
  pinnedQuest?: Id, flags: Record<FlagId, boolean>, activeStep: number,
  nextId: number, playedTime: number, outsideSinceStep?: number
}
```

| Dependent records | Required fields and validation |
|---|---|
| player and settings | add address, mentor ID, movement facing, cooldown deadlines, fatigue/starvation/safe-hour progress, scent and warning latches, daily bonus keys and lifetime species. Apprentice has no warriorName, currentName matches rank, warrior requires T07 choice. Device volume, contrast, controls, text and motion stay outside save. `scent` is `{ isOn, step, hasFound? }`, the step at which the nose tires or may begin again, and whether it has found something since it is on. `drinkAtStep` is the step from which water refreshes again. `action` exists only during a deed: a jump `{ kind, id, startStep, from, direction, length, outcome? }` or a drink `{ kind, startStep }`, and while it does nothing is saved. |
| clocks and AI | tick is calendar from D1 06:00, day/season/minute checked caches. activeStep counts physical steps, playedTime in active ms. Persist per-action deadlines by clock, phase, facing, target, patrol/path goal, cursor, repath deadline and pending ordering, remaining ETA, last accepted crossing side and cooldowns. Rebuild routes deterministically from saved path origin, goal and tie rules, check cursor against position. No platform timers. |
| Demand, Duty, DailyLedger | one entry per home NPC with one optional meal receipt, distinct hunter/shift/share, departed flag. The priority follows from role and injury at the meal and the hunting grounds from the day, so neither is stored. Store incoming by source, withdrawals, refusals, waste, later delivered IDs for open objectives, XP/social/reputation caps, incident flags, previous category run lengths and pending emergency. Reconcile fedToday with receipt. The pile must equal `opening + incoming − eaten − spoiled.pile`, clan meals must equal the receipts, and each report must lead to the opening of the next day. A save settles all boundaries up to its tick before it is written and is checked like a loaded one, so nothing reaches the disk that could not be read again. Role and clan of every cat must match the catalog, and every runtime ID, also a rootCatchId, must have been allocated. |
| NpcState extensions | home role, legal position or last position plus travel plan, status recovery deadline, one binding, follow HP, eligibility/shift, milestones, daily talk/companion bit, gain total, ≤12 ordered memories. Store 28 clan NPCs under npcs and Tau once under world.wanderer, with a shared actor selector and no fictitious clan. Cats of the own clan carry `relationship`, `bondToday` (what today has added, at most 8) and `talksToday`, others none of them. What a cat does in the camp is not stored, it follows from the time, its duty and its binding. Only its position and an unfinished way are. |
| Quests | A quest that comes only once uses the ID of its definition. `objectives` holds the progress on every objective of the quest up to its target, `bindings` the cats that wait, `choices` the answer per dialog node, `processedEventIds` the facts of the current delivery. Every save is checked: the step must be the first unfinished one, the answers must match the progress, a cat is bound exactly while its quest runs, `tutorial.stage` matches the finished lessons, `pinnedQuest` runs, achievements are unique and in order. An optional objective holds no step up and stays open until the quest ends. Steps can name a guide, companions and the places where cats of the quest wait, a quest can name the prey of its lesson, which needs an objective about scent, catch, deposit, offer or meal. An objective can carry effects of its own under `success`, so far only a checkpoint, which happen with it and not with its step. A quest without a report ends with its last step. |
| ActorPlan, PreyActor, Trail | ID, kind, zone, pose state, target and deadlines, alert, spawn source, last path decision, legal transform, attack and per-target hit ledger where applicable. Trail is same-zone timestamped points over ≤12 action seconds, bounded by sample rate. Serialize inactive animals and ambient timers. A `PreyActor` is `{ id, kind, pos, facing, mode, untilStep, path, stops, alert, trail, quest? }` with the modes forage, wander, alert, startled and flee. It carries its own trail of at most 24 points `{ x, y, step }`, which goes with it. `quest` marks the prey of a lesson, which never counts among the animals of its zone. |
| GroundItem, Companion, SpotState, QuestItem | item plus legal pos, companion NPC plus bag and last bonus step/count, spot ID with ready day and occupancy, or separate objective object with owning instance, kind and count. Four player pieces, three herbs, eight active quest entries. Extend PreyItem with immutable rootCatchId, source (player, NPC, companion, grant or event) and actorId surviving split, drop and transfer. M10 filters personal source and deposit time, T07 additionally filters catch time. Each prey ID in one place, 1..species portions, spoil day = catch day + 2. Pile ≤40 portions, stock 0..12, population 0.35..1. SpotState lists only picked spots, so a missing entry means a ripe herb. |
| Incident and SceneStep | def and instance, zone, phase, actor/socket leases, start, deadline or suspended remaining ticks, outcome latch, branch, progress and retry reward keys. At most one ambient plus one border. Bindings point back. |
| objectives and counters | typed whitelists from catalog. Keep choices, event high-water marks, unique targets, thresholds, step start, deadlines, encounter grant flags and staged rewards. Completed records compact to result, choices and milestones. Counter keys include hunt results, meals, support, victories, incidents and active time. |
| DailyReport, SeasonSummary, Milestone | day range, ledger totals, reputation delta, friendships, quests, marker minima, discoveries and supply. Last 20 days, aggregate older seasons into totals. Permanent unique story decisions and firsts store typed result, day and identity at occurrence. No growing transcript. |

## Commands and facts

```ts
type Envelope = { generation: number, step: number, seq: number, command: Command }
type ModalEnvelope = { generation: number, lease: Id, expectedRevision: number, seq: number, command: ModalCommand }
type Fact<K extends keyof Payloads> = {
  eventId: Id, tick: number, step: number, type: K, actor: Id, payload: Payloads[K]
}
type Transfer = { itemId: Id, portions: number, source: Id, destination: Id }
type Payloads = {
  preyDeposited: Transfer & { caughtAtTick: number, origin: Id },
  markerRefreshed: { markerId: Id, before: number, after: number },
  enemyRetreated: { enemyId: Id, encounterId: Id, cause: RetreatCause },
  choiceMade: { nodeId: Id, choiceId: Id, instanceId: Id },
  npcTalked: { npcId: Id, nodeId: Id }, zoneEntered: { zone: ZoneId, portalId: Id }
}
```

Distribute via `type DomainFact = { [K in keyof Payloads]: Fact<K> }[keyof Payloads]` for narrowing. Extend Payloads using the same closed discriminated structure. No free-form script evaluation. Rules receive authoritative positions, timestamps and actor attribution from the reducer. Never trust a client-supplied amount, damage, label or target eligibility.

| Command discriminants and data | Required guard → emitted facts |
|---|---|
| MoveInput(vector), SetSprint(on), SetCrouch(on), ToggleScent, AttackOrPounce(direction), Dodge(direction) | normalized, legal state, resources and timers → moved(distance), scentChanged(on), smelled(source), attackStarted(attackId), hit(attackId,target,amount), cleanDodge(attackId), preyCaught(preyId,itemId,kind,portions) or missed |
| Interact(target,verb), Mark(marker), Drink, Treat(npc), Talk(npc), Inspect(socket) | focus/range, safe phase and duration still valid → drank(stamina), markerRefreshed, treated(target), npcTalked, inspected(socket), poiVisited(poi), herbPicked(spot,kind) |
| DepositPrey(orderedIds), EatPortion(item,confirmed), Drop(item), Collect(item), Give(target,item), DeliverHerb(ids), TakeRation | ownership, no combat, legal location/capacity and priority confirmation → preyDeposited per accepted piece, preyDropped/preyCollected/consumed/handedOver with Transfer, stockChanged(before,after,cause), fed(npc,item), reputationChanged, herbsDelivered, rationTaken(day). `EatPortion` names a carried piece or the oldest one in the pile. Collect and gathering (`Interact` with verb `gather`) are live commands, the others belong to a paused panel. |
| Talk(npc,node), ChooseDialog(node,choice), AcceptQuest(offer), Report(instance), Pin(quest), AssignParty(ids), Dismiss(npc), StartScene(id), ChooseName(option) | top lease, expected step/version, bindings, valid offer and NPC → npcTalked, choiceMade, questChanged(instance,status), partyChanged(ids), promoted(name), checkpointRequested(reason). A cat accepts only the line it has to say at that moment. An answer can carry a deed: `offerMeal` gives the cat a portion from the pile and reports mealOffered(npc,item), without an item if it has eaten already. A locked answer is refused. `Talk` is refused for a decision and for a report. `Pin` ends an own mark (trackingChanged). |
| Sleep(mode), Observe(id), Track(target), SetGameplay(options), Save | authorized modal or location, time, confirmation, stable point → dayOpened(day), watched(id), trackingChanged(target), settingsChanged(options), saveRequested(reason). Save success is a storage receipt only. Track is accepted from the paused map and on a live step, where the last one wins. Its target is a discovered place or another known open zone, anything else changes nothing. Arriving ends it. |

Rules answer facts with further facts: objectiveMet(instance,objective), questChanged, xpGained(skill,before,after), bondChanged(npc,before,after), reputationChanged(before,after,cause), achievementUnlocked(id) and checkpointRequested(reason). The rewards of a report, the next lesson and the release of its cats belong to the same change as the report. No loaded save can stand between them.

Scheduled facts of the food supply are preySpoiled(pile,bag,ground) and dayOpened(day) at dawn, emergencyStarted(day) when it is decided, stockChanged with cause `hunt`, `emergency`, `clanMeal` or `spoilage`, supplyLow(stock,forecast) after a meal and treated(npc,method) at 16:00. They carry the tick of their boundary, also during sleep.

Quest machine `locked → available → active → ready → completed`. Allow active → next step active, daily active/ready → failed on abandonment or expired at deadline, expired unaccepted offers unpenalized. Main retry stays active or reopens available, never terminal failure. A fact is delivered once in allocator order to each eligible instance. One pass over matching objectives then record event ID, even if it matches several predicates. Persist processedEventIds for the live delivery window and a monotone processed-through sequence after each drained boundary. Ignore earlier facts on replay. Distinct actions on the same target require separate proof or a distinct-target set. Lessons follow each other without an offer, so they begin as `active`. An objective marked `questStart` already counts during earlier steps, all others only during their own. A cat that already stands at a place has visited it when the step begins. After completion reject all events for that instance. Reserve reward keys per encounter/step and commit once with transition. Limit repeat histories by retaining aggregate counters and recent report references. Use bounded dedup for endless mode.

## Durable protocol

```ts
type SaveReason = 'creation'|'tutorial'|'day'|'story'|'beforeScene'|'return'|'manual'
type SaveEnvelope = {
  schemaVersion: number, gameVersion: string, slotId: SlotId,
  saveId: Id, parentSaveId: Id | null, createdAt: string,
  reason: SaveReason, payload: GameState, sha256: string
}
```

Store coalesced reasons ordered as above in payload checkpoint metadata, with catalog/balance version. Use a fresh storage ID outside game RNG. Canonical JSON per [RFC 8785](https://www.rfc-editor.org/rfc/rfc8785), UTF-8 bytes of payload only, WebCrypto SHA-256 lowercase hex. Reject duplicate keys, lone surrogates, nonfinite values, unsafe integer counters, excessive nesting and unknown fields. Verify envelope separately including UTC ISO date and reason. Checksum detects accidental damage only. No raw HTML, script evaluation or external URLs from files.

1. Coalesce reasons through the end of the stable boundary. Queue creation before T01, tutorial milestones, new day after offers, main completion, pre-M06/M09, camp return after ≥1,800 active outside steps plus dirty revision, or manual in safe camp. Save allowed only alive, no combat, danger, transient hit/action, decision, load, open transaction, unresolved transition or active setpiece. Treat hunger zero with imminent fatal drain, unsafe proximity, active hazard or unavoidable scripted damage as danger. Conservatively defer at zero hunger until fed and require a safe exit or accessible recovery before saving critically low HP. Reject manual saves under the same conditions with reason. Keep pending requests visible and recheck each boundary. No trigger on blur, pause or close.
2. Mandatory creation, promotion, tutorial transitions and pre-scene barriers freeze at the candidate boundary. Build a detached, validated candidate. Creation cannot start, promotion cannot announce completion and dangerous scene cannot launch before success. On failure retain staged candidate for retry, offer cancel to last committed state with warning or explicit guest recovery. For ordinary saves also hold simulation from capture until commit/abort (UI remains responsive). This eliminates a late pre-death write. Cancel pending intents on death. No force-save after failure.
3. Serialize per slot. Hash/validate **before** opening one IndexedDB readwrite transaction. Within it compare stored revision with expected, reject stale tab, rotate last verified current → previous, install candidate, metadata, revision and last-slot pointer atomically. Keep a revision tombstone on deletion. If recovering from previous, preserve that valid generation instead of copying corrupt current. No unrelated await during the transaction. Only oncomplete reports success. Abort/block/quota leaves the old pair intact. Ignore retired session receipts, refresh on conflicts. A confirmed fresh overwrite starts a new lineage, retain old valid backup with explicit label. Delete both generations and associated backups only on confirmed deletion.
4. Death → freeze → discard entire session → verify current → construct a new generation with neutral input, rebuilt caches, no trigger replay. Offer dated previous if current fails. If both fail, import or title. Pre-scene load returns at safe start with retry prompt. Validate walkability. For otherwise valid local geometry drift use nearest legal reachable point (BFS, tile-index tie), log correction, preserve quests. If none, reject. Reject illegal positions in external imports.
5. Export latest verified save as `donnerclan_<name>_tag-<day>.json`. Import ≤5,000,000 bytes before parsing, validate source schema/hash, IDs, bounds, catalog refs, rank/quest, monotone time, spatial and ledger consistency. Reject future schema. For older supported versions require consent, back up original bytes, run pure adjacent migrations with validation after each, recompute digest and rebind slot metadata only on verified candidate. Commit backup and rotation together or abort. Import into empty or confirmed destination only. Device preferences survive. Test an actual old fixture for each supported pair, synthetic pair until a second schema exists.
6. On write failure show persistent unsaved state, retry, allow explicitly labeled emergency export of a validated stable live snapshot. If storage unavailable **before** creation offer explicit guest session, with the same atomic in-memory current/previous barriers, death behavior and download warning before exit. Never silently convert a failed normal creation. Bound backups by retaining the latest pre-migration generation and offering export before replacement. Monitor encoded size in long-run tests to keep exports reimportable.
