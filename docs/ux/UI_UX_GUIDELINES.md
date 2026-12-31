# Interaction and accessibility

[GDD §§4, 5, 15](../design/GDD.md) govern behavior. [Runtime](../architecture/ARCHITECTURE.md) owns time, [systems](../architecture/SYSTEMS.md) own legality, [art](../art/ART_DIRECTION.md) owns tokens and [QA](../testing/TEST_PLAN.md) verifies every row. Use concrete German copy with second person or chosen name. Calm language even in shortages. Ranks and difficulty are separate labels.

## Routes and attention

```text
Start → Hauptmenü ┬ Fortsetzen → geprüfter Speicherpunkt
                  ├ Neues Spiel → Platz → Katze → Name und Anrede
                  │                     → Schwierigkeit → Übersicht → Speichern
                  ├ Spielstände ↔ Details ↔ Importieren / Exportieren / Löschen
                  └ Einstellungen / Mitwirkende
Spiel ↔ Pause ↔ Einstellungen / Hilfe / Speichern / Exportieren / Hauptmenü
  ├─ Karte ↔ Questbuch ↔ Clan ↔ Profil
  ├─ Beute / Chronik / Gespräch / Begleitung / Behandlung
  ├─ Schlaf → Tagesbericht → Spiel
  ├─ Namenswahl → Zeremonie → Nachtwache
  ├─ Tod → Laden / Hauptmenü
  └─ Ehrung → Weiter als Krieger / Hauptmenü
```

Single world screen under a modal stack. All panels, choices, system dialogs, route changes and background loss hold independent pause leases. HUD, live danger warnings, contextual targeting, tracking and toasts never pause. No eating from pause during combat. An instant legal transaction refreshes a paused panel once. A timed action closes its initiating overlays and starts after resume. Cover focus loss immediately, clear input, return via “Weiterspielen”. Explicit pause remains until its own dismissal. Sleep, vigil and scene playback have pause/skip controls. Skipping presentation preserves choices and scheduler mutations. A loading animation can be skipped or cancelled back to safety, entry waits for validated resources.

## Responsive layouts

Desktop ≥1000 CSS px, tablet 600–999, compact below 600. Portrait overrides orientation, short height overrides decorative spacing. Examples show group placement at 100%.

```text
1280×720 · Erstellen                       360×640 · Erstellen
┌────────────────────┬──────────────────┐   ┌────────────────────────┐
│  Vorschau          │ Fell  Gesicht    │   │  Vorschau     Größe    │
│  Waldboden         │ Körper  Name     │   │  ← Ansicht →   Pose    │
│  Katze + Portrait  │ Grau ✓   Silber  │   ├────────────────────────┤
│  Spielgröße        │ Muster   Augen   │   │ Fell Gesicht Körper …  │
│  ← Ansicht → Pose  │ weitere Optionen │   │ Auswahl   ✓   ↕        │
├────────────────────┴──────────────────┤   │ Fehler beim Feld       │
│ Zurück                      Weiter    │   │ Zurück         Weiter  │
└───────────────────────────────────────┘   └────────────────────────┘

1280×720 · Spiel                            360×640 · Spiel
┌───────────────────────────────────────┐   ┌────────────────────────┐
│ Mondpfote     Tag 2 · 09:20   Pause   │   │ LP  Ausd. Hunger Energie│
│ Gesundheit 90    Jagd 1/2     Karte   │   │ 09:20  Jagd 1/2  Pause │
│ Ausdauer   72                         │   │ Haufen 18 · ausreichend│
│ Hunger 65  Energie 80                 │   │          ↗             │
│                 Spielfeld             │   │       Spielfeld        │
│             E · Ansprechen            │   │      Ansprechen        │
│ Beute 1/4  Haufen 18 · ausreichend    │   │ Steuerung    Nase   E  │
│ Karte  Aufgaben  Clan  Chronik        │   │           Pfote Sprint │
└───────────────────────────────────────┘   └────────────────────────┘

640×360 · Touch                             800×600 · Panel
┌───────────────────────────────────────┐   ┌────────────────────────┐
│ Werte    09:20   Aufgabe   Karte  Ⅱ   │   │ Zurück  Clan    Hilfe  │
│ Haufen     Warnrichtung        Nase   │   │ Heute versorgt  12/16  │
│    Stick     Ansprechen   Sprint  E   │   │ Grenzen    Mitglieder ↕│
│            Schleichen  Rolle  Pfote   │   │ Auf Karte zeigen       │
└───────────────────────────────────────┘   └────────────────────────┘
```

Portrait hint “Im Querformat hast du mehr Platz” with “Trotzdem spielen”, no forced rotation. Reserve safe-area insets, dynamic viewport height and keyboard-resized scroll area. Include portrait, current name, day, season, weather symbol and word, bag count and exact totals. HP red, stamina gold, hunger green and energy blue with unchanged symbols in contrast mode. Desktop vitals group ≤240 px. Compact vitals use four icons with short labels, numeric values and bars, two top rows with time, current task and pause. Supply line sits at playfield edge. Put map and less frequent panels in a labeled quick menu when space is tight. Keep a direct map target if minimap hidden. Minimap ±12 tiles, facing, camp, quest, borders, no unearned prey positions. Touch stick bottom left, right cluster of up to six 56 px buttons in 3×2 (scent, sprint, crouch, dodge when legal, paw, context). A 176×116 cluster plus 112 px stick and 8 px gap needs 296 px clear width. Switch to 116×176 (2×3) below this. Reserve a 56 px map/pause/quest strip, sharing status space on short screens. Prompt above cluster. Preserve a clear center and move/duplicate directional tells into safe space before collapsing noncritical HUD. Hide touch controls for mouse/keyboard until touch input.

At 150% allow multiline values, shorter labels with full accessible names, stacked bars, expandable objective and internally scrolling content. Keep controls at least 44×44 CSS px, live touch controls ≥56×56 with ≥4 px gaps. Use fixed minimum target dimensions independent of font zoom. Short creator uses small sticky preview, category selector, scrollable fields and sticky footer. At smallest height with keyboard move preview inline, scroll focused field and errors above keyboard. Long German compounds wrap, full names visible in detail. No focus or tell behind chrome. Below 480 px width or height a panel takes the whole screen except for a margin of 8 px. Only its middle scrolls: title, result of the last action, main action and “Schließen” always stay in sight. A panel never grows wider than the screen, however long a German word is.

## Input and feedback

| Intent | Keyboard / mouse | Touch and acceptance |
|---|---|---|
| Move, sprint, sneak | WASD/arrows, Shift, C | stick deadzone 0.12, sprint hold, sneak toggle, configurable. Last active mode wins. |
| Scent, act, dodge | Q, Space, R | nose, paw, evade near danger/training. Show cost, cooldown and unavailable reason. |
| Interact, cycle | E, Tab with world focus only, click nearby | context button, repeat target tap cycles. Quest > rescue > NPC > supply > collectible, then distance and ID. Show outline, name, verb. Multiple verbs open menu. Only a cat with an open decision or a report counts as quest. A press aims at the body of a cat, which is higher than its paws. |
| Inventory, map, quests | I, M, J | bag, minimap, banner. I or the button “Beutel” opens the bag, I closes it again unless a question is open. A stored key set from before gets I for the bag, or the first free key if I is taken. Distant click marks only. Right-click map places waypoint. A click or tap uses what is in reach and nearest to the pointer, up to 1.5 tiles beside it. A thing out of reach within 1 tile of the pointer, or a cat within 0.75, wins if it is nearer to it and answers “Zu weit entfernt.” With nothing in reach there the nearest place within 2.5 tiles is marked if it is discovered. Repeating keeps the mark. An unknown place answers “Unbekannter Ort. Geh näher heran.” for 3 s, until a new goal, zone or discovery ends it. On the map picture a right click takes the closest discovered place within 16 px, else the zone, and always answers below the picture. Nothing in the world reacts to it. |
| Other panels and track | Esc pause, proposed K clan, B chronicle, F next objective | pause, labeled panel buttons, target control. One pin at a time. The own mark leads the arrow before the quest. F takes it back to the quest, pressed again it goes to the next open objective and names it. |
| Talk | E or Space on “Weiter” turns the page, Enter answers | “Weiter”, “Überspringen”. E never answers a question and never turns a page nobody has read: held, repeated or pressed within 0.4 s after the last page it does nothing. The same holds for every other press on a page, by whatever means the page has come, and for one that began on the page before. The usual answer lies where “Weiter” was, the other one beside it. Esc ends a talk without any effect as long as its last page has not been shown. |
| Navigation | Tab/Shift-Tab, arrows in groups, Enter/Space, Esc | tap, back, visible close. Esc pops one optional layer, never accepts a mandatory choice. |

All gameplay keys rebindable, warn on collision and offer swap/cancel, restore defaults. Native text fields suppress game shortcuts, keyboard focus stays visible. Pointer capture per finger, allow move + sprint + action, allow simultaneous keyboard and touch, last non-neutral axis wins. Clear all on pause or orientation change. For pointer cancellation, lost capture or device removal release only that source. Ignore repeats for discrete actions. DOM outside controls passes through to canvas. Never dispatch the click that closed a panel into the world. A press belongs to the screen on which it began, in the running game also to its button. It also keeps its aim: if the cat walks on or another key acts before the finger lifts, it still means what lay there when it went down, or answers “Zu weit entfernt.” Once something else lies where it hit, another screen, a button that has just come up or the next thing to take, the second half of a double press reaches nothing. This holds for the mouse, for fingers and for Enter and Space on a button. A held Enter presses once. E names a new press each time, so pressing it twice takes two things. The stick takes every press. The screen follows the last input: a key of the game or a click of the mouse hides the touch controls and brings the key hints, the next touch turns it around. Escape changes nothing, because it only leads to the pause and out of panels, and no key takes the controls away from under a finger. If a button goes away with what it did, the game takes the focus back.

Priority threats → threshold crossings → interactions → progress → decorative cues. Announce thresholds once per crossing, keep critical icons. Active enemies only show HP. Show hunt arc only with a legal candidate. Give concrete messages such as “Zu weit entfernt”, “Du brauchst 10 Ausdauer” and “Das ist fremdes Territorium”. Show catch name, portions and relevant progress, mark status and “Grenze erneuert”. Show zone arrival and progress for 1.5 s, an answer for 3 s and each news of the clan for 5 s, one after the other, single queued achievement toast (optional), no obscured targets. A toast stays for 5 s, one after the other, waits for closed panels, for other messages and for the naming ceremony, and “Erfolge melden” in the settings turns them off. During a talk all messages hide, on small screens (below 600 px of width or 481 px of height) also values, supplies and buttons. News nobody asked for wait while a panel covers them or the window is left. The same words twice in a row are two messages, also for a screen reader. Numbers, marker states and location derive from the same revision as objectives.

## Screen acceptance inventory

| Surface | Required behavior and observable check |
|---|---|
| Boot, install, update | First start explains local storage and backup. Show meaningful loading stage, retry corrupt pack, “Offline bereit” only after verification. Update later keeps play, save and confirm before restart. Storage denied offers “Als Gast spielen” and explains export. |
| Title and credits | Continue resolves most recent committed slot, disabled with reason when empty. Credits show original creators, license details and fan notice. Back restores focus. |
| Slots and recovery | Three cards with actual portrait, current name, rank, day, season, active time and date. Show empty/damaged, import/export, dated fallback. Delete/overwrite separate confirmation with cancel focused, new pointer-down required away from original location. Validate before replacement. |
| Creator | All §4.1 controls including independent eyes, labeled swatches with tick and border, miniature shapes. Four views, idle/walk/crouch, actual-size toggle, instant portrait and same masks. Solid disables but preserves pattern color. Describe insufficient contrast and legal alternatives. “Katze würfeln” changes appearance alone, “Aussehen zurücksetzen” restores short solid grey coat, green eyes, standard build and tail, pointed ears and no markings. Address defaults neutral. No drag-only control. Appearance locks on start except outline. |
| Name and address | Native field, prefix suggestions, “Name würfeln” independent, live normalized name, inline collision/format errors persist until fixed. Kätzin, Kater, neutral. Back retains draft. |
| Difficulty and confirmation | Schüler / Krieger (default) / Waldwächter with effects and independent assists. Review cat, name, address and difficulty. Dirty cancel prompts. “Ausbildung beginnen” once, retry failure without slot changes or lost draft. |
| HUD and lessons | Introduce one relevant input at a time with device prompt, persistent help index, trainer marker and “Deine Ausbildung wartet auf dich” at hold. After three misses offer direction, distance and assistance. No timed choice or auto-success. The banner shows title, what to do with the bound keys or the touch control, progress, and an arrow with place and distance. It opens the questbook, folds to one line for good and shrinks while the own mark leads. A met objective shows for 1.5 s, then the arrow leads on. A triangle floats above the cat with whom the quest goes on, the minimap has a ring that stays at its edge. How much it says follows the room that is left, not the screen: below 18 rem of height, in a column of less than 16 rem (18 rem on screens below 600 px) below 24 rem, the title goes, all lines of the hint after the third and, at the held clock, the whole hint. Below 6 rem place and distance take one line, below 4.6 rem the hint two. Folded it is one line. On short landscape screens the task is on the left and everything else on the right, so the own cat stays in sight between them. Where only one message fits beside the task, a disk in it stands for the note about saving, and for the moment of more than 38 letters the task gives way. No message may end up behind a button, whatever the font. Only at 360×640 with 150% does the unfolded task cover the upper half of the own cat, or all of it at the upper edge of a zone. |
| Dialogue and actions | Speaker, portrait, page counter, 2–4 answers only for decisions. Skip to decision, revalidate action, focus first safe option. Explain blocked choices and warning retry. The panel lies at the lower edge and is as low as its page allows. The camera puts both cats in the middle of the room above it, even past the edge of the map as far as the panel hides that. They turn to each other, the player sees name and role. A press beside the buttons leaves the focus on them. The whole text is there at once. What the talk has changed stands below it. A cat that has not eaten takes a portion on the last page of an everyday talk, always the oldest fresh piece. While a report is being written to disk, the result of the quest stays, on failure with “Erneut versuchen”, “Notexport” and “Hauptmenü”. |
| Questbook and patrol | Group main, daily, optional and personal, show progress, deadlines, giver and “Auf Karte verfolgen”. Default pin story. Party selector shows 0–2, disabled reasons, route, remaining visits and report. Empty state directs to deputy. Only what is done and what can be done now is listed, never a later step. Each open objective with a place or a cat has its own “Route anzeigen”. Finished quests and achievements with their day stand below until the chronicle takes them. Opening it changes nothing. |
| Map | Nine zones revealed progressively, named exits, discoveries, ownership, legend and accessible destination list. “Route anzeigen” points to next portal, never teleports. Unknown area stays labeled. |
| Bag and pile | Four pieces, three herbs, separate quest items, age text, remaining portions and total. Drop, eat one, hand in one/all, visible refusals. Warn before priority override. Empty state shows hunt hint. “Abgeben” appears in the bag only in camp and names the reason while it is not possible. Prey of the last day is pale, carries a clock and says that it spoils in the morning. “Alles ablegen” at the pile takes prey only and says that the rest stays in the bag. Why the main action is not possible stands in its own line below the last result, so neither hides the other. While the pile has room for some pieces only, it names the free portions and each piece shows whether it still fits. The question before a meal names each reason and the reputation it costs, “Abbrechen” is focused. The pile in the world shows about one picture per three portions. |
| Clan and profile | Today x/16, forecast, weakest and mean by sector, nine marks, three relations and NPC list. Profile portrait, rank, bond, latest three memories or empty, location, availability and route only. Show “Notjagd unterwegs” when scheduled. |
| Healer and rest | Preview cost/alternative, result and cooldown, critical exception visible. The healer's den shows the stock of herbs and takes all bundles at once, a full stock leaves the rest in the bag. The emergency ration is offered only while it is allowed, otherwise one line says why not. Nap, full sleep, gathering rest and miss warning. Vigil replaces sleep. |
| Pause, help and settings | Resume, safe manual save or exact lock reason, export, settings and title with dirty confirmation. Pending disk indicator, “Gespeichert” for 1 s only on success. Error offers retry and “Notexport”. Help is a list of topics, one open at a time, and names the bound keys or the touch controls, whatever was used last. It opens from the pause menu and from the questbook. Whoever closes a panel that lies on another one finds the focus on the button that has opened it. The way back of the browser or the phone ends a talk and otherwise opens the pause menu. |
| Name, vigil and gatherings | Three distinct names, recommendation and explanation. Announce chosen name and rank, three observations retained on skip, gathering truce and missed-meeting route. |
| Chronicle and report | Filter history/clan/discovery, 12 achievements, 18 external POIs, bestiary, 20 reports. Single day summary of inflow/use/waste, friends, reputation, tasks and critical marks with “Neuen Tag beginnen”. After waking it follows the lines on the night, and the pause menu shows it again under “Tagesbericht”. Emergency hunt and reputation appear only if there was any. Seasonal recap on transition. |
| Death | Freeze, gentle fade, “Dein Weg endet hier nicht.” Show checkpoint day, place, time and approximate active time lost. “Letzten Speicherpunkt laden” primary, “Zum Hauptmenü” secondary. Never save. |
| Finale | Verified history, name, mentor, skill, help and patrol stats with zero-history wording. “Weiter als Krieger” primary, menu secondary, reload remains endless. |

## Accessibility acceptance

Use native semantics, headings and labels, modal trap with focus returned to invoker or next logical heading, inline errors linked to controls, throttled live region only for significant events. Test menus and dialogues with screen reader. Canvas play has no full screen-reader claim. Dialogue text ≥16 px even at 85%, other normal text ≥16 px at default scale, desktop dialogue target 18 px, contrast 4.5:1 normal and 3:1 large text/controls, redundant shapes and labels for color and sound. Verify every screen with keyboard and touch across the [UI matrix](../testing/TEST_PLAN.md).

Persist camera zoom 0.85/1/1.2 and minimap visibility. Persist device UI scale 85/100/125/150%, text instant/normal/slow, master and three buses 0–100 plus mute, motion reduction, contrast palette, scent density, bindings and hold/toggle. Respect system motion preference initially. Reduced motion removes shake, hitstop, flashes and automatic preview, reduces particles and permits manual views without losing cues. Keep aim, hunt/combat assists and difficulty with gameplay state. Reject difficulty changes in combat/setpieces. No retroactive rolls, penalties or locked achievements.
