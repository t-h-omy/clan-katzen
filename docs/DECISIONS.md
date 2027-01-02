# Decision register

[GDD v1.1](design/GDD.md) governs product behavior. [Audit](design/GDD_REVIEW.md) records technical resolutions and rationale. The owner approved ADR 0001–0003 and recommendation O2 on 2026-12-29 in the assignment for K01–K12. O2 and the three demands of 2027-01-02 are the only adopted GDD amendments.

| Record | Decision | Status |
|---|---|---|
| [0001](adr/0001-runtime.md) | Strict TypeScript, headless rules, adapters and candidate compatible toolchain | Accepted 2026-12-29 |
| [0002](adr/0002-time.md) | Calendar versus action time, continuous contacts | Accepted 2026-12-29 |
| [0003](adr/0003-saves.md) | Two generations and stable commit barriers | Accepted 2026-12-29 |
| [O2](design/GDD_REVIEW.md) | Tutorial: awake wait to evening after the report, no second meal for a fed cat, recoverable lesson supply, surplus spawn limits while the clock is held, explicit eating at full hunger | Accepted 2026-12-29 |
| [Three demands](design/GDD.md#genehmigte-änderungen-nach-v11) | Children learn the game within its first minute, it never crashes, a mid-range Android phone keeps steady 60 pictures a second instead of at least 30 | Given by the owner 2027-01-02 |
| [O1, O3–O5](design/GDD_REVIEW.md) | Creek, markers, event offers and predator assistance | Awaiting owner, needed from K13 |
| [Publication](planning/DEPLOYMENT.md) | Explicit approval and rights clearance for distribution | Closed to publication |

For a new choice record the affected requirement, old and new behavior, alternatives, rationale, evidence, migration consequences, reviewer and status. Use the [ADR template](adr/0000-template.md) for consequential changes. Update GDD and changelog only with approval of product amendments.

## K09 · The worst fed cat eats first

| Field | Content |
|---|---|
| Requirement | [GDD §6.7](design/GDD.md) orders the common meals by priority and leaves ties open. [System rules](architecture/SYSTEMS.md) broke ties by ID. |
| Before | Priority cats, then injured cats, then all others, each group by ID |
| Now | The same groups. Inside a group the cat with the lowest nourishment eats first, the ID settles equal values. |
| Alternatives | ID alone. A start that moves on every day, which ignores who went hungry. |
| Rationale | With IDs alone the same cats miss their meal in every shortage. The last ones by ID are warriors, too weak cats do not hunt, and the pile shrinks further. |
| Evidence | `npm run sim`, 20 seeds × 80 days without any help of the player: 79.4 % of all meals instead of 34.1 %, the worst ten days bring 109 instead of 15 of 160 meals, no cat is ever too weak to hunt instead of 69 days per run. With the expected help nothing changes. |
| Migration | None. Saves carry the nourishment of every cat. |
| Reviewer and status | Technical tie-break by the creating agent, read by a separate review agent. Implemented 2026-12-31. The owner can still reverse it in `mealOrder`. |

## K09 · Smaller technical choices

| Gap | Choice | Reason |
|---|---|---|
| Which hunting ground and which priority belong into the save | Neither. The ground follows from the day, the priority from role and injury at the meal. | A stored copy could contradict its source, for example after an injury at 11:59. |
| Prey in a zone that nobody visits | It spoils and is booked like all other prey, at the same boundary. | GDD §6.7 counts from the day of the catch, whoever owns it. |
| Several pieces dropped at one spot | Each lies on the first free spot beside the others, always in reach. More than 64 per zone are refused. | They would hide each other, and the save stays small. |
| Pile in the world | One picture per three portions, at most 14, the oldest prey pale | Its state is visible without a panel. |
| Weather of a later day in the forecast | Counts as clear | The forecast must not reveal random numbers. |
| Key for the bag in key sets stored before | I, or the first free key if the player uses I for something else | No stored choice is overwritten, and no key does two things. |

## Review of K01–K12 · The first minute is played instead of read

| Field | Content |
|---|---|
| Requirement | The owner asked on 2027-01-02 that children learn the game within its first minute. |
| Before | Six pages with about 290 words before the cat could move, then four seconds of walking, a talk of three pages and a full display. |
| Now | Two presses, then a ball of moss that rolls away when it is hit: three pushes teach running, one second of crouching teaches sneaking, two jumps teach the paw. One control at a time is on the screen. |
| Alternatives | A text page with all controls, a film, or a separate training level. Children skip pages, nobody learns a grip by watching, and a level of its own would delay the story. |
| Rationale | Eight-year-olds read about a hundred words a minute. At most 63 words up to the last jump leave more than twenty seconds to play. A ball answers every touch at once and cannot be lost. |
| Evidence | `tests/e2e/first-minute.spec.ts` counts the words and plays the minute by keys and thumbs, `tests/integration/ball-play.test.ts` measures the play alone. No child has tried it yet. |
| Migration | Older saves of the first lesson keep what they have done, the play counts as done for everybody who has talked to the leader (`src/app/slots/play-defaults.ts`). |
| Reviewer and status | Derived from the requirement by the creating agent, open to objection. Implemented 2027-01-02. |

## Review of K01–K12 · The way back never costs a game

| Field | Content |
|---|---|
| Requirement | Nothing that a child does by accident may lose its play. On Android a finger that comes in from the edge is the way back, and the stick lies near that edge. |
| Before | The first way back opened the pause, the second closed it, the third left the page without a question and without a save. After a game the way back led through old pages of the menu. |
| Now | The way back does what Esc does. A running game keeps up to four entries of its own in the history of the browser and renews them with the next press. Back in the menu the way back leaves the page at once. Whoever leaves with unsaved play is asked by the browser. |
| Alternatives | A question of our own at every way back, or a save whenever the page is left. Browsers allow no window of ours at that moment, and GDD §18.1 rules out saving just because the app is closed. |
| Rationale | Chrome passes over entries that a page adds without a press. That is why they come with a press in the game and never as an answer to the way back. |
| Evidence | `tests/unit/visits.test.ts`, `tests/e2e/way-back.spec.ts`. The gesture itself and what Chrome does with its own button can only be tried on a phone. |
| Migration | None. |
| Reviewer and status | Found by a separate review agent, built by the creating agent. Implemented 2027-01-02. |

## Review of K01–K12 · The arrow leads around what is in the way

| Field | Content |
|---|---|
| Requirement | The owner asked on 2027-01-02 that children learn the game within its first minute. GDD §3.2 asks for an arrow to the next zone. |
| Before | The arrow pointed at the goal as the crow flies. Simulated children who stray and follow it literally stood at a rock or a fence for at least five seconds in 25 of 181 first lessons, one of them for more than four minutes. |
| Now | The arrows beside the cat and in the task, and the distance, follow a way that a cat can walk: around rocks, trees, thorns and closed land, and around water where that is quicker. In 519 such lessons nobody gets stuck any more. |
| Alternatives | A line on the ground or a companion that walks ahead. Both show more than a child has to see at once, and a companion comes with the second lesson. |
| Rationale | Nobody who is eight asks whether an arrow means the direction or the way. |
| Consequences | In a maze of rocks the arrow may point away from the goal for a moment. The triangle above a cat and the ring on the map still show where it is. |
| Evidence | `tests/unit/guide.test.ts`, `tests/integration/play.test.ts`. From 305 places in the camp to 15 goals and in the other eight zones to 43 goals following the arrow always arrives. It takes 5 to 14 µs. |
| Migration | None, nothing of it is saved. |
| Reviewer and status | Found by a separate review agent, built by the creating agent. Implemented 2027-01-02. |

## Review of K01–K12 · Smaller technical choices

| Gap | Choice | Reason |
|---|---|---|
| Which pictures are drawn | All of them up to 100 a second, above that every second one | 60 that come steadily look calmer than 100 that come and go, and a phone that draws half as much stays cool and keeps its speed. |
| When a step is seen | One picture later for the display around the world, at once for the world | Rules, world and display never fall into the same picture. |
| Who paints the floor of a zone | A worker, or the page if there is none. Its pieces go straight to the graphics card. | It was the longest stop of all. |
| Plants, rocks and fences | Drawn in rows from one picture that holds all small things | Hundreds of single objects cost more time than everything else in the picture. |
| Size of the picture | The stage sets it itself, Phaser only draws | In three of four turns of a phone Phaser kept the old size, and without room it stopped for good. |
| A graphics card that does not start or goes away | Two tries with it, one without it. If it goes away during play, the game stands still and cannot be resumed until it is back. After five seconds it saves where the rules allow it, for at most two seconds, and a page offers a fresh start. The game stays behind that page and comes back by itself if the card does. | Phones take it away from pages in the background, some for longer than five seconds. Nobody can play what nobody sees. |
| An error in the middle of a game | The game ends with a page that loads the last save or leads to the menu. An error of the sound only ends the sound. | Nobody knows what a broken game would do next, least of all to a save. |
| A fresh start of the page | Always leads to the menu first | Otherwise a page that fails would be opened again and again. |
| Translation by the browser | Refused for the whole page, and every piece of text has an element of its own | The words are German by design, and a translator that moves pieces of text made React fail while it took them away. |
| Two fingers | Enlarge the menu, never a running game | In the game they belong to stick and buttons. Whoever came in enlarged saw a part of it and found no way out. |
| Windows smaller than those of GDD §15.5 | Below 360 px of height shorter values and smaller letters, below about 450 × 360 px the whole display shrinks | On a divided screen buttons lay outside the window. The sizes of the GDD stay as they are. |
| A storage that does not answer | After one second a note says so, after ten the try counts as failed and the next one opens a new connection. If nobody confirms a save, a look into its place tells whether it has arrived. | Before, the game stood still for up to ten seconds without a word, and a connection that was dead without telling so stayed dead until the page was loaded anew. |
| Several presses while a save is still loading | Only the last one counts | Before, the first one blocked all others for as long as it hung, even “Fortsetzen” in the menu after an error. |
| Another tab has saved the same game | No “Erneut versuchen” any more, only “Notexport” and “Hauptmenü” | Every further try fails as well, because the other tab is ahead. |
| Own marks and unknown places | Only once the lesson has shown the map | A tap on the heap of prey set a mark in the first minute, and the arrow then led there. |
| What a jump costs at first | Nothing where the ball lies, until the lesson shows the values | Whoever jumped for fun read “Du brauchst 10 Ausdauer.” before there was anything to see of it. |
| Words for sneaking | Whoever has to hold the key or the button reads “Halte … gedrückt” | The setting is there for children who need it, and “Tipp auf …” was wrong for them. |
| The note about the data of the browser | Begins with “Für Eltern:” | GDD §18.2 asks for it at the first start. It is no reading for a child that wants to play. |
| How evenly a phone draws | `?bildrate` at the end of the address shows it in a corner | Nobody here has a phone to measure with. Nothing of it is stored or sent. |

## K10 · The naming of T01 counts during the first walk

| Field | Content |
|---|---|
| Requirement | [Objective register](design/CONTENT_SPECIFICATION.md), T01: move 4 s → leader confirms apprentice and mentor → three places → birch. Arrows mean ordered steps. |
| Before | Nothing, no quest existed. |
| Now | All steps stay in this order. Only the answer to the leader already counts while the first step still runs. |
| Alternatives | The leader refuses to speak before the fourth second, or asks a second time. |
| Rationale | The way to the high rock takes less than four seconds. Whoever walks straight to the leader would stand in front of a silent cat, and a decision must not be asked twice. |
| Evidence | `tests/unit/quests.test.ts` and `tests/integration/first-lesson.test.ts` play both orders. A separate review agent played 72 whole lessons with reloads in between. |
| Migration | None. |
| Reviewer and status | Technical choice by the creating agent, read by a separate review agent. Implemented 2026-12-31. |

## K10 · Smaller technical choices

| Gap | Choice | Reason |
|---|---|---|
| When a talk counts | With its last page. Broken off before, it changes nothing. | Friendship, memory and line order must not follow from a press that was meant for something else. |
| Which key answers a question | Enter, a click or a tap on the answer. E only turns pages. | E opened the talk and is easily held or pressed twice. |
| How to give a cat a portion | A second button on the last page of an everyday talk, only for fresh prey and only while the cat has not eaten | No own mode and no menu before every greeting. Prey that spoils the next morning still counts as fresh. |
| Whether a cat fed by hand also eats from the pile | No, it has had its meal of the day. | One meal per cat and day, as the accounts of K09 demand. |
| What happens to a report whose save fails | The report stands, the result page stays until the game is on disk or the player leaves for the main menu. | GDD §18.1 asks for a save after each lesson, and nothing already told may be taken back. |
| Which goal the arrow follows | The player's own mark, then the followed quest. F drops the own mark first. | Whoever marks a place wants to go there now. |
| Where the clan is before the routines of K16 | One post, one nest and, for ceremonies, one seat for each cat, in the content of the cat | The camp is never empty, and the routines only have to replace the posts. |
| Whether the position of a cat decides anything | No. Hunts, meals and the pile are booked as before. | The accounts of K09 stay independent of a blocked way. |
| Saves of earlier packages | On loading they get the lesson of their stage, earlier ones count as done (`src/app/slots/quest-defaults.ts`). | Nobody has to start over. |
| What follows T01 until K11 brings T02 | Free play up to 20:00, then the clock holds as in every unfinished training. The questbook says that the next lesson does not exist yet. | An honest end instead of a lesson that cannot be finished. |
| The mentor during T01 | Bound and waiting at her post, also at night | Architecture rule for quest cats, she must always be in reach. |
| Several news of the clan at once | One after another, 5 s each | A line with three of them takes longer to read and does not fit on small screens. |
| No room for the note about saving beside another message | A disk before that message stands for it | GDD §18.1 asks for a visible disk while a save is due, and no message may end up behind a button. |
| How often the bar of the first steps moves | In 20 steps instead of with each step of the simulation | GDD §19.5 forbids redrawing the display all the time. |

## K11 · What counts early in T02 and T03

| Field | Content |
|---|---|
| Requirement | [Objective register](design/CONTENT_SPECIFICATION.md): T02 follow → scent → sneak → catch → report, T03 return → deposit → offer → eat → talk → sleep. Arrows mean ordered steps. |
| Before | Nothing, neither quest existed. |
| Now | The steps stay in this order. In T02 scent and sneaking count from the start of their step, scent as soon as the nose finds something, the catch from the start of the quest. In T03 everything except the talk and the night counts from the start of the quest. |
| Alternatives | Everything only in its step. Everything from the start, which would skip the two lessons about scent and sneaking. |
| Rationale | Whoever catches the mouse before sneaking has a mouse, and a second one only for the protocol would be wrong. Scent and sneaking have to be tried where the mentor explains them. In T03 nobody shall bring, offer or eat twice because of an order that no rule of the clan demands. |
| Evidence | `tests/integration/first-day.test.ts` and `tests/integration/hunt-play.test.ts` play the day in the given and in other orders, with reloads before every step. |
| Migration | Saves from K05 to K10 get the fields of the hunt and, after T01, the quest T02 (`src/app/slots/hunt-defaults.ts`). |
| Reviewer and status | Technical choice by the creating agent, read by a separate review agent. Implemented 2027-01-01. |

## K11 · Smaller technical choices

| Gap | Choice | Reason |
|---|---|---|
| When another mouse comes | 1.5 s after the last one, while the lesson asks for a scent or a catch. In T03 only while no own fresh piece is in the bag or lies in any zone, and for the offer and the own meal only while the pile holds none. | O2 wants supply that is never lost for good and no surplus. |
| Where it comes | At the first or last stop of its round, at least five tiles away if one of them is | CONTENT_SPECIFICATION asks for a distance of five. The round is authored, so the mouse never appears in a wall. |
| How difficulty, aid and lesson act together | They multiply, the lesson with 0.6 | GDD §17.1 multiplies profile and aid and leaves the lesson open. |
| What “activate scent once” in T02 means | The nose has to be on and find something, prey or herb. It may go on while the cat walks. | Where the cat comes into the sand pit there is nothing to smell. Counting the key alone would teach nothing. |
| Misses that count for the help of the mentor | Only those in the sand pit during the step “Hunt” | A jump on the way, at home or before the lesson has explained the hunt says nothing about it. |
| How often the mentor offers help | After every third miss, once the cat has landed, with other words from the sixth miss on. The misses belong to the save, so loading changes nothing. | An offer, no interruption. Whoever still misses needs it again. |
| How long her panel ignores presses | 1.2 s instead of 0.4 s, and a cat that sneaks goes on sneaking | It comes unasked in the middle of a hunt, where the next jump may already be on its way. |
| Where the arrow leads during the hunt | To the prey until it is there and within five tiles, after three misses all the way. Without anything to eat left it leads back to the hunt. | Within five tiles the prey is in the picture on every screen, and finding it there is the lesson. |
| When the first catch is saved | With the catch itself, also if it comes before its step | GDD §12.1 wants a save after the first successful hunt. Saving with the step lost an early catch. |
| Pressing on an animal | Jumps in its direction, or says that it is too far away | GDD §5.1 names cats and things. A mouse that does not answer would look broken. |
| Tab and the keys of the game | Tab never leads to a button while the cat moves, whichever key changes the target, and every key of the game but Shift, which Shift+Tab needs, gives the focus back to the world | In a hunt the space bar would otherwise press a button. |
| Where a cat can drink | At every place with the sign of water: the pond in the camp and the crossing of the brook | GDD §7 names both. |
| Free jump without prey | 1.5 tiles | No document names a number. Shorter than a hunt, so nobody crosses the map by jumping. |
| A companion behind a closed passage | Comes home. In an open zone it waits where the player has left it. | In saves from K10 Birkenfeder can be out with the hunters when T02 begins, where nobody could fetch her. |
| News that nobody has read before a new day | Are dropped | The report of the morning says the same, and hunters of yesterday would confuse. |
| A saved jump that no longer fits the map | Is dropped when loading | No cat may land inside a wall. |
| A portion from the own bag for a cat with priority | Counts as the offer of T03 | The cat is fed, which is what the lesson is about. |
| How T04 exists before its rules | Complete data, every reference checked, marked `isAhead`: listed, never started, the clock holds at 20:00 of day 2 | MASTERPROMPT_02 asks for the definition, K14 and K18 bring marks and meetings. |
| To whom T04 is reported | Birkenfeder | The GDD names nobody, and she goes along. |
| Saving during a jump or a drink | Waits until it is over, by hand too | A loaded game never begins in the air. The catch itself is saved after the landing. |
| Where a smell comes from | The place within five tiles, farther away only the direction and a trail that lacks the last two seconds | GDD §6.1: no exact position from afar. |
| Key of the jump | Space only while the world has the focus. A click or tap in the display gives it back to the world, Tab does not. | Space also presses buttons. Whoever clicks the task away wants to go on playing. |
| Place of the sixth touch button | “Ziel wechseln” stays there until dodging exists (K14) | No button without an effect. |
| Aids that can be chosen | Hunt and aim assist, the combat assist comes with the fights | The same. |
| Answers that are not possible | Stay visible, locked, with their reason | The player learns what would be possible. |
| Where T03 begins to speak | On the last two pages of the report of T02 | The text of T03 in the content specification follows on that report. Two talks in a row with the same cat would be one too many. |
| The end of T03 | The report of the morning names the finished lesson and the next one | The lesson ends with the night, after which no cat waits for a report. |
| Waiting for the evening | Counts as time awake, hunger and energy fall as in play | Whoever only waits does not rest. |
| Empty bag at the pile | The panel says so, and the task leads back to the hunt | VERTICAL_SLICE asks for the way back. |
| Cats of other clans | Only the one that T04 needs is in the catalog | The others come with their meetings. |
| Where wind drifts through the air | Only in zones in which hunting is possible | It explains the hunt. In the camp it would only be restless. |
| How the world loses color while the cat follows its nose | A translucent haze over the picture | No filter over the whole picture, so slow devices keep their speed. |
| Trail points right at a visible animal | Are left out | They would hide the animal. |
| Prompt of the jump with touch | None, the paw lights up and shows the price | The words would hide the prey, and the paw is where the thumb is. |
| When a delivered piece glides to the pile | Once the panel is closed | Nobody would see it behind the panel. |
| Lower camera on small screens | Where one side is at most 480 px, the cat walks 40 px below the middle | The task box would hide prey in the north. |
| What the display learns about the world | Only which zones have been visited, not their animals | The map must not show prey, and the display must not be drawn again with every step of a mouse. |
| Prey without room after a change of a map | It is removed when loading | A mouse is no reason to refuse a save. |
| Errors in the browser tests | Any error that the page throws fails the test | A crash of the drawing went unnoticed in K10: a cat that had never been near stopped the picture at the next change of zone. |

## K12 · Sound is built from code in the browser

| Field | Content |
|---|---|
| Requirement | GDD §16.4 and the [asset manifest](art/ASSET_MANIFEST.md): original music and sounds, seamless loops, crossfades of 1.5 s, at most 16 sounds at once, at most 13 MB of audio, no external requests, provenance for every family. |
| Before | Nothing, the game was silent. |
| Now | Music is written as notes and sounds as small instruments in `src/game/presentation/sound`. A worker of the page renders what the game needs next, in mono or stereo at 24 kHz. The code for all of it has 19 kB, no sound file is downloaded. |
| Alternatives | Files rendered beforehand and checked in, about 5 MB even when compressed. Recordings or libraries of others, which need rights that nobody has cleared. |
| Rationale | The pictures of the game come from code for the same reasons: provenance is beyond doubt, every change can be read in a diff, and a test compares the result with the ledger. The price is one to two and a half seconds of work on another core after the first press. Until a sound is ready the game is silent there and never waits for it. |
| Consequences | A device that cannot run the worker plays without sound and says so in the pause menu. Files can replace single sounds later without any change outside that folder. |
| Evidence | `tests/unit/{sounds,mixer,sound-player,sound-view,paws,sound-license}.test.ts` for notes, loop seams, loudness, limits, crossfades and order, `tests/e2e/sound.spec.ts` in real browsers. Nobody has listened yet. |
| Reviewer and status | Technical choice by the creating agent. Implemented 2027-01-01, the sound itself waits for the owner. |

## K12 · Smaller technical choices

| Gap | Choice | Reason |
|---|---|---|
| Loudness at first | Everything at 80 %, short sounds at 90 %, kept on the device | No document names a number. Steps and hints must be heard above the music. |
| Who decides what sounds | The app turns facts and the picture into sounds (`src/app/sound-view.ts`), the mixer only plays them | Rules know nothing of sound, and a loaded game repeats nothing because it repeats no fact. |
| When a friend is heard and seen | Once the talk is closed, together with the sign above the friend | Behind the panel nobody would see it. |
| How night is drawn | Ground, things and cats get their own tint, cats the faintest one, and no filter lies over the picture. Only a browser without WebGL cannot tint and gets a thin blue veil. | GDD §16.1 wants readable contrast at night. Cats stay easy to find at midnight, and slow devices keep their speed. |
| Colors of dawn and dusk | Within the hours of GDD §3.3, in the evening gold, red, blue, in the morning blue, rose, gold, and no minute changes more than a little | The GDD names the hours, not the colors. |
| The night before the report | Passes for 1.3 s before the report can be read, with the cat asleep, and no key closes the report before that. With reduced motion it is over at once. | The sleep is part of the day, and a report that is there at once hides it. |
| Waiting for the evening | The cat sits awake at the den while the hours pass. Only a nap and the night show it asleep. | Whoever waits does not sleep, and the report says so as well. |
| What is heard of a rest | The evening, then the morning, a finished lesson or a warning about hunger. Everything else from these hours stays silent, and nothing comes twice. | Many hours pass in one moment. All their sounds together would be noise. |
| When an achievement is heard | When its message appears, and only then | It waits behind panels and other news. A melody without words would explain nothing. |
| Light of the ceremony | Beams over the high rock from the start of the game until the cat has its name, the rest of the picture darker only while somebody speaks | It shows where to go, and the first view of the camp shall not be dull. |
| What the cat does when nothing happens | After the eight seconds of GDD §16.3 it sits down, washes, sits, turns its ears and sits again, always in this order. Every movement ends it at once. | The GDD says “at random”. An order needs no chance, and nobody notices the difference. |
| A dead cat | Lies down | It would otherwise stand beside the words about its death. |
| A key that is up again before the next step | Still moves the cat by one step | Before, the shortest presses did nothing on some devices. |
| Where the display lies over the cat | The camera gives way, to the side, down or up, until nothing that stays covers the own cat. Upright, task and own mark wait on low screens until the hint about the screen is answered. Exceptions are a talk, and the largest words on screens on their side with less than 640 px of width | With large words on a small screen the task and the values covered it, on phones the stick and the hint about the screen as well. Each part counts by its own place, so a corner far from the cat moves nothing, and a corner that leaves no room below or above it counts as a side. The second exception lies below the smallest screens of GDD §15.5. |
| What lies beside a map | At all four sides its two outermost tiles go on, each time turned over, and every way that leads out is painted on | The camera now looks beyond the edges. Copies take almost no time, and only on an open way would anybody see them repeat. |
| A black cat at night | A line of moonlight above its fur, only on the own cat, as strong as the night is dark | GDD §16.1 wants readable contrast. Brighter fur would have changed the color somebody has chosen. |
| Pictures behind a page of the menu | While the styles hide the canvas, Phaser takes its steps without drawing (`src/game/presentation/stage.ts`). | The frame loop also drives the cats in the editor and the sound, so it cannot simply stop. A hidden canvas gives no back pressure: without a graphics card Chrome queued every picture, and ten seconds on the settings held up all that followed for 45 seconds. Now it is 0.2. |
| What the button offers first | Whatever the arrow of the task leads to: a place, a cat or prey on the ground. What the player has picked with Tab or used last comes before it, until it is out of reach or the quest brings something else into reach. | GDD §5.3 puts what a quest is about before every cat. On the way home the mentor walks beside the player, and at the pile the button offered a talk with her instead of handing the prey in. |
| How much the task says | Follows the size of the screen, not the room that is left beside the buttons | Each button that came up changed the task, and with it where the world lay. |
| “Deine Ausbildung wartet auf dich” on small screens | Takes the place of the hint for five seconds, then a pause sign beside the clock stands for it, with words for screen readers | The GDD asks for the note. For the whole evening it hid what to do next, which is the only way to let the clock go on. |
| A window that goes on below | Fades out at its lower edge until its end is reached, unless the whole box has the focus | On low screens a row of buttons ended exactly at the edge, and phones show no scroll bar before somebody scrolls. The fade would also take away the ring that shows the focus. |
| A finger that scrolls across a slider | The slider goes back to its value as soon as the browser takes the finger to scroll | Whoever scrolled through the settings changed the volume. |
| The name of the new apprentice on low screens | Stands beside the title instead of below it | Both cats stay in sight above the words. |
| Own portrait beside the values | Left out where large words leave less than 26 lines of height | The values matter more than a picture of the cat that is in sight anyway. |
| A refused name | Its reason stands right below the field and moves into sight, each time it is refused | On phones it stood below the edge, and the button seemed dead. |
| Tab at the end of a window | Goes round inside it, with Shift the other way, and text that scrolls is a stop in every browser | GDD §15.5 asks for it. Browsers go on to their own buttons. Firefox without a visible window came back from there to the button it had left, so nobody could eat with the keyboard alone. |
| A picture that still loads | The game stands still, as before, and now says “Der Wald wird geladen …”. If it never comes, the game says that as well, not only the menu. | On a slow line whoever continues at once saw the values over an empty screen. |
| Which trees are drawn | Only those near the picture are in Phaser's list, and round marks are drawn with at most 16 corners | Phaser sorts the whole list again whenever a cat moves and gives each circle a hundred corners. The new light would have made slow devices slower than before. |
| How the floor of a map is painted | Row by row, with every pixel as before | The change of zone froze the picture for a third of a second here and for seconds on slow devices, longer than its fade. Now it is a tenth. |
| When the ways between the zones are worked out | While a game loads, from all passages at once | During play the first of them froze the picture, for 60 ms here and for almost half a second on a processor slowed six times. Loading takes 0.03 s and 0.3 s longer instead. |
