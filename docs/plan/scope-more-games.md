# Scope: more games (backlog B-6)

Status: **decisions D1–D10 [CONFIRMED by owner, 2026-12-08]** ("all as recommended"); the design details stay
**[PROPOSAL]** until each phase's gate. Built on `family` (owner in chat, 2026-12-08: "build them all out on family").
ADR-0061 records the decisions in MG0.

## 1. Summary

Four games beside the tower-defence game, from the owner's list (backlog B-6, 2026-12-05):

| Game | What a child does | Questions it uses |
|---|---|---|
| **Mission Flashcards** | Works through a short deck on one topic; a missed card comes back sooner, a known card later | Any published question in the deck's topics (multiple choice, picture select, number select, typed) |
| **Alien Match** | Turns over alien cards to pair a question with its answer | Questions with a short answer that fits on a card (number answers, one-word answers, multiple choice) |
| **Rocket Countdown** | Answers as many as they can to fuel a rocket before launch | Fast facts: times tables, number bonds, spellings (generators and typed answers) |
| **Word Lab** | Spells a word by catching letter aliens; puts punctuation in a sentence; fixes a sentence | Spelling words (letter tiles, typed word); punctuation and grammar questions |

The owner's four rules (B-6) shape the plan:
1. **Assets by category, never tied to one game.** The picture library's kinds already are (alien, boss,
   background, activity object, …); the games use them and add only the kinds no game has yet (§3.5).
2. **Made in one click in the admin**, from approved assets and published questions, as levels are (LD18, LD21, AB5).
3. **A game registry.** Each game says which question types it can use; the admin turns games on or off, gives
   them topics or decks, sets options and previews them.
4. **One learning record.** Every game's answers count in the same per-topic record, and My progress shows every
   game.

## 2. What exists and what is missing

From a survey of `family` on 2026-12-08 **[VERIFIED by reading the code; file references in the survey notes below]**.

**Reused as it is:**
- The question bank: published, immutable activity versions in `content`, the bank reader (`api/shared/selection/
  bank.py`), the 216 topics with their years and allowed types (`contracts/topics.json`), and the template generators
  (TIMES_TABLE, BOND_TO, ADD_WITHIN, … give endless fast-fact questions with their answers).
- Showing and judging every question type: `LearningPanel`, the parsers and the canonical answers in `@scd/shared`.
- The learning record: `SUM#<subject>#<topic>` items carry no game or run field, and My progress reads them.
- The picture library (kinds, approval, Draw with Claude, the "in use" check), the publisher's create-only files
  and pointer, and the one-click maker pattern.
- Profiles, school year and Easy or Hard, the SESSION lease, sign-in, the speech clips and their cache.

**Missing (each game needs it):**
1. **A game registry.** Nothing in `current.json`, the routes, Home or the admin knows a game other than tower
   defence.
2. **A way to record answers outside a run.** Attempts live only on a run's slots and reach `SUM#` only through the
   ops route.
3. **Speech outside a run.** R15 (`POST /api/speech`) needs a `runId` and `slotId`.
4. **Choosing questions by topic.** Today questions are chosen only by the wave-set slot plan.
5. **Per-card review state** (Flashcards) and **sprint scoring** (Rocket Countdown).
6. **Question types Word Lab needs:** there is no "place the punctuation" type and no spelling generator.

## 3. The shared foundation (before any game)

### 3.1 The game registry (game data, published like levels)

A create-only file `game-data/games/<version>.json`, written by the publisher, named by its **own pointer**
`game-data/games/current.json` (`{"gamesVersion": "g<n>"}`), moved with If-Match as `current.json` is. Per game:

| Field | Meaning |
|---|---|
| `gameId` | `flashcards`, `alien-match`, `rocket-countdown`, `word-lab` |
| `enabled` | On Home or not |
| `decks` | Named topic lists by school year, e.g. "Times tables 2, 5, 10" → `maths-times-tables-2-5-10` |
| `options` | Per game: deck size, timer, card count, … within limits in `contracts/limits.json` |
| `assets` | Approved pictures it uses, by kind (card back, rocket, letter alien, background) |

The interaction types each game can show are fixed per game **in code**, not in the file (the admin's Games page shows
them): a type a game cannot draw cannot be turned on by data. A deck may still be narrower in practice, because it
only offers the types its topics allow (`contracts/topics.json`). **[PROPOSAL, MG0]** (an earlier draft had a
`questionTypes` field the registry could narrow; dropped as nothing needs it yet).

Old games keep working: a play pins the registry version it started with, as a run pins its ruleset.

**Why its own pointer, not a field in `current.json`** (found in MG0, 2026-12-08): the earlier draft put
`gamesVersion` in `current.json` as schema 3 and said older readers would ignore it. They do not: `parse_current`
refuses any unknown key and any schema but 1 or 2 [VERIFIED `api/shared/game_data.py:150-169`; the same in
TypeScript, `web/game-core/src/data/game-data.test.ts:184`]. A rollback (`artefacts_from`) to a release from before
MG2 would then fail to read the live `current.json`. A separate pointer is never read by tower-defence code, so every
older release keeps working. **[PROPOSAL]**

### 3.2 Plays: the record outside a run

A **play** is one go at a game. Items in the `game` table, beside runs (no new table, so it is freeze-safe):

```
PLAY  U#<sub> / PLAY#<playId>              gameId, gamesVersion, deck, status, startedAt, finishedAt, score, items[]
GAME  U#<sub> / GAME#<gameId>              bests, streak, last played (what Home and My progress show)
CARD  U#<sub> / CARD#<activityId>          Flashcards only: box 1-3 and when it is next due
```

- **Start** (R77, §3.8): the server picks the play's questions from the bank (§3.3), pins each version and stores
  them on the PLAY item. It returns them in the allow-listed form the run's pack (R10) uses, which includes what the
  browser needs to judge an answer, because the browser judges first (below). The server never trusts the browser's
  verdict. *(Corrected 2026-12-08: an earlier draft said "without their answers"; runs send the browser what it
  needs to judge.)*
- **Answer:** the browser judges at once with the shared canonical answers, so play feels instant; the attempts
  go to the server in small batches and on finish. **The server judges again** and its result is what is recorded,
  as for runs.
- **Counting:** a question counts in `SUM#<subject>#<topic>` (the same counters the tower-defence game writes) in the
  transaction of the batch that resolves it, so answers count even when a play is left unfinished, as a run's slot
  counts when it resolves. *(MG1, 2026-12-08: the earlier draft counted at finish.)*
- **Finish:** in one transaction, items tried but not resolved fail (and count), the PLAY item closes, and GAME (plays,
  best score) and, for Flashcards, CARD are written. *(MG3, 2026-12-08: a Flashcards finish answers with `cards`, each card's new
  box and when it is due; R77 and R78 give each Flashcards item its card's `box`; a Flashcards start draws the cards
  that are due or new first and the others only to fill the deck.)*
- The SESSION lease covers plays too: one device at a time per account, whichever game. A play holds it with its
  `playId` in the lease's `runId` (information only), so the existing renew (R13) works unchanged.
- Resets (Settings): learning history also deletes CARD items; the whole profile also PLAY, GAME and CARD.

### 3.3 Choosing questions by topic

A general reader over the published bank: questions for these topics, this school year band, these interaction
types, N of them, seeded. It is what `selection/plan.py` does per slot, without waves. Template topics give
fresh instances (Rocket Countdown can never run out of times tables).

### 3.4 Speech for plays

R15 gains a second form, `{playId, itemId, variant}`: it reads the caller's PLAY item to find the clip, as it now
reads a slot. The clip cache and keys stay as they are.

### 3.5 Asset kinds

The library's `kind` is already the category the owner asked for; the admin's Pictures page groups by it. Kinds
the games add: **`card`** (card backs and frames, Alien Match and Flashcards) and **`rocket`** (Rocket Countdown's
rocket and its stages). Letter aliens reuse **`alien`** with the letter drawn on by code, so any approved alien can
carry a letter. Backgrounds reuse **`background`**.

The kinds each game draws, fixed in code (`api/shared/games.py` `ASSET_KINDS`) **[PROPOSAL until the MG2 gate]**:
Flashcards background and card; Alien Match background, card and alien; Rocket Countdown background and rocket;
Word Lab background and alien. MG4 added `card` and MG5 `rocket` (2026-12-08), both 256×256 like the other object kinds; a game lists a
kind's approved pictures on the Games page.

### 3.6 Player and admin

- **Home:** a row of game cards under the maps (only games turned on), each with Play and the child's best.
- **My progress:** the subject and topic cards stay (every game now feeds them), plus one card per game played.
- **Admin, "Games"** (new sidebar section): the registry. Per game: on or off, decks, options, assets, a preview
  (the real game on fake data, as the level preview), and **Make it for me** (§3.7).

### 3.7 One click

**Make it for me** on a game fills a draft registry entry from what is approved and published: decks from the
topics that have enough published questions for each year (the Bank status rules), assets from approved pictures
of the right kinds, default options. The owner reviews, previews and publishes, as with a level.

As built in MG2 (2026-12-08) **[PROPOSAL until the MG2 gate]**:

- **A deck per topic** for the school years in which the topic holds at least `minItemsPerDeck` (12) published
  questions of a type the game can draw (a template counts its instances, as a play draws them).
- **Each game's subjects** (`GAME_SUBJECTS`): Flashcards and Alien Match any subject; Rocket Countdown maths and
  spelling (§4: times tables, bonds and spelling words); Word Lab spelling (its spell decks). By hand, any topic.
- **A mixed deck per subject and year** ("Maths mix (Year 4)") where no single topic of that subject is deep enough
  but its topics are together: up to 12 topics, deepest first. Without it, Years 3 to 5 would get no deck (§7).
- Every approved picture of the game's kinds, newest first, up to 20; options at their defaults; on or off kept from
  the draft (a game new to the draft starts off).
- The publisher refuses a deck of a game that is **on** with fewer questions for one of its years than a play starts
  with (BANK_NOT_READY), so no child is offered a deck that cannot start.

### 3.8 Routes (planned; reserved in this document only)

`contracts/routes.json` must equal player-api's allow-list and the routes Terraform makes (`test_routes_contract.py`,
G-12), so a route goes into it in the phase that builds it, not before. The numbers below are reserved here so that
nothing else takes them. **[PROPOSAL until the MG1 and MG2 gates]** R77–R79 and R15's second form were built in MG1.

| ID | Method and path | Function, authoriser | Body or answer | Phase |
|---|---|---|---|---|
| R77 | `POST /api/plays` | player-api, player | `play-start.schema.json`; answers with the play and its questions (§3.2). A replay with the same `playId` returns the same play | MG1 |
| R78 | `GET /api/plays/{playId}` | player-api, player | The play as stored: its questions, the answers recorded so far, its status (for a reload part-way) | MG1 |
| R79 | `POST /api/plays/{playId}/answers` | player-api, player | `play-answers.schema.json`: up to 20 answers; `finish: true` closes the play and adds to `SUM#`, GAME and CARD in one transaction | MG1 |
| R15 | `POST /api/speech` (exists) | tts, player | Gains the form `{playId, itemId, variant}` beside `{runId, slotId, variant}` | MG1 |
| R2 | `GET /api/me/progress` (exists) | player-api, player | Gains `games`: per game finished, `{gameId, plays, bestScore, lastPlayedAt}` (built in MG3) | MG3 |
| R5 | `POST /api/me/resets` (exists) | player-api, player | Also deletes PLAY, GAME and CARD items | MG1 |
| R80 | `GET /api/admin/games` | admin-api, operator | The live registry and the draft; also the rules from code, the bank's counts per topic, year and type, the approved pictures of the games' kinds and Make it for me's entry per game | MG2 |
| R81 | `PUT /api/admin/games` | admin-api, operator | Save the draft registry: `{games, revision}` (`games.schema.json`'s list; the revision read, 0 for none); 256 KiB body (`bodyMaxBytes.adminGames`) | MG2 |
| R82 | `POST /api/admin/games/publish` | admin-api, operator | `{revision}`: the publisher (synchronously) writes `game-data/games/<version>.json` and moves `game-data/games/current.json`; a refusal is 409 PUBLISH_REFUSED | MG2 |

Contracts written in MG0: `contracts/schemas/games.schema.json` (the registry), `play-start.schema.json` (R77),
`play-answers.schema.json` (R79) and the `games` block of `contracts/limits.json`, all **[PROPOSAL until the MG1
gate]**, with `api/tests/unit/test_games_contracts.py` holding the schemas' bounds to the limits.

## 4. The games

Each game is one phase unless noted. Each reuses `LearningPanel` for the question and adds its own frame.

- **Mission Flashcards (1 phase).** A deck of 8 to 12 cards; three boxes (Leitner): wrong goes back to box 1 and
  comes back in this deck, right moves up a box and comes back on a later day. No timer. Uses every type the deck's
  questions have. The simplest game, so it goes first and proves the foundation.
- **Alien Match (1 phase).** A 3×4 grid (6 pairs) or 4×4 (8 pairs) for older years; each pair is a question and
  its answer on alien cards. Only questions whose answer fits a card: number answers and one word. Tries are
  counted, never limited. A match is an attempt in the record; a wrong turn-over is not (it is memory, not
  knowledge). *(MG4, 2026-12-08: "fits a card" is a one-step question with a prompt of at most 60
  characters and an answer of at most 12 with no spaces; no two pairs share an answer; a made pair is sent as the
  item's first accepted answer; deck depth is counted in card pairs.)*
- **Rocket Countdown (1 phase).** Each right answer adds fuel; the rocket launches when the countdown ends, higher
  with more fuel. Template questions (times tables, bonds) and spelling words. Typed or number-select answers. See
  decision D4 on time pressure for the youngest. *(MG5, 2026-12-08: the play pins its countdown at the start by the
  child's school year, Reception to Year 2 the young one; fuel is right answers; how high is a place, from just off
  the launch pad to the stars; the rocket launches when the countdown ends or the questions run out.)*
- **Word Lab (2 phases).**
  - *Spell it:* letter aliens float past; tap or press their letters in order. It is ARRANGE LETTERS shown as
    catching, so the existing spelling questions work as they are. *(MG6, 2026-12-08: the aliens float in place; the word is checked
    when its spaces are full; a sound tile such as "sh" is caught by its button; any other question of a deck is
    shown in the learning panel, so `fix` decks of grammar questions play already.)*
  - *Punctuate it and fix it:* a new interaction type, **PUNCTUATE** (tap the gaps in a sentence and choose the mark),
    added to both checkers, the admin editor and the topics' allowed types. Until it exists, "fix a sentence" uses
    the multiple-choice and arrange-sequence grammar questions already in the bank. *(MG7, 2026-12-08: the marks are
    the full stop, comma, question mark and exclamation mark, named in the answer, `"3=comma;6=stop"`; capital letters
    are written in the sentence, not chosen; a word may carry a fixed mark, and no gap follows it; PUNCTUATE is
    allowed for three topics (sentence punctuation, fronted adverbials, commas for meaning); it is played in the
    learning panel inside Word Lab; a punctuate deck counts sentences, a fix deck questions.)*

## 5. Phases (stage MG): after the freeze (D1); MG0 may be built during Phases 72–73

| Phase | What | Owner action | Size |
|---|---|---|---|
| MG0 | Decisions settled (§6), ADR-0061, the registry and play contracts (`contracts/`), routes reserved (§3.8) | Review | S |
| MG1 | Plays: start, answer batches, finish (server judging, SUM# updates, SESSION), resets, speech for plays; tests on DynamoDB Local | Release | L |
| MG2 | The registry: publisher action and its own pointer `game-data/games/current.json`, admin Games page (on/off, decks, options, assets), Make it for me, preview | Release; make one game | M |
| MG3 | Home's game row, My progress per game; **Mission Flashcards** | Release; play it | M |
| MG4 | **Alien Match**, with the `card` kind | Release; draw cards; play it | M |
| MG5 | **Rocket Countdown**, with the `rocket` kind | Release; draw a rocket; play it | M |
| MG6 | **Word Lab: spell it** (letter aliens) | Release; play it | M |
| MG7 | **Word Lab: punctuate and fix it** (the PUNCTUATE type) | Release; write and approve a few; play it | L |
| MG8 | Keyboard and axe pass over the four games, playtest with the children *(2026-12-08: the journeys run with and without reduced motion, a fix-deck journey added, 0 axe findings; [the playtest sheet](../validation/playtests/MG8.md))* | Playtest | S |

Each phase follows the loop in [build-phases.md](../build-phases.md#the-loop-for-every-phase): build, check, gate,
stop for review.

## 6. Decisions (all as recommended: owner in chat, 2026-12-08)

| # | Decision | Recommendation |
|---|---|---|
| D1 | **When:** before or after the tower-defence freeze (Phases 72–74) | **After.** 72 and 73 are mostly your actions (alarms, acceptance, playtest) and 74 is one release; ADR-0058 put a production-ready tower-defence game first. Everything here is additive (new item kinds in the same tables, new game-data files, new routes), so it fits after the freeze with the plan guard enforcing. I can build MG0 while you do 72–73 |
| D2 | **Where questions come from** | **The existing bank**, by topic, year and type. No per-game question sets; anything published works in every game that can show its type |
| D3 | **Who judges** | **Both:** the browser at once for feel, the server again for the record (as runs) |
| D4 | **Time pressure at ages 5 to 7** | **No fail state.** Rocket Countdown always launches; the timer only decides how high. Years 1–2 get a longer countdown (an option in the registry) |
| D5 | **Flashcards' memory** | **Three boxes per child per question** (CARD items), next due 1 day and 3 days; simple and explainable to a parent |
| D6 | **Word Lab's new type** | **Spell it first with existing types** (MG6); PUNCTUATE as its own phase (MG7), since a new type touches the checkers, the editor, the topics and AI drafting |
| D7 | **New picture kinds** | **`card` and `rocket` only**; letter aliens are ordinary aliens with a letter drawn by code |
| D8 | **What counts in the learning record** | **Every answered question, in every game**, in the same `SUM#` counters; Alien Match counts a made pair, not a wrong turn-over |
| D9 | **Badges** | **Later.** Today's badges are tower-defence only; learning badges across games are a separate item (backlog) |
| D10 | **Schools platform** | **Unchanged:** a port to `dev` later, never a merge (B-6) |

## 7. Risks and unknowns

- **The learning record's meaning changes.** "Done 40 times tables" would mix tower-defence slots and sprint answers.
  Acceptable (it is the same learning), but My progress should say so. **[ASSUMPTION]**
- **Sprint answers are cheap.** A child could fill counters fast with easy facts. The per-topic view already shows
  per-topic counts; no weighting is proposed. **[ASSUMPTION]**
- **Bank depth.** Alien Match needs short answers; some topics will have too few. Make it for me only offers decks
  that pass a minimum (like Bank status). **[VERIFIED 2026-12-08, MG2]** on the live family bank (1,284 published
  activities; a read-only query of the activity headers' topic, type and age fields, counted with
  `shared.games.bank_counts`): with one deck per topic, Flashcards would get 6 decks for Reception, 12 for Year 1, 11
  for Year 2, 1 for Year 3 and none for Years 4 and 5. Years 3 to 5 have 35 to 39 topics with questions, but the
  deepest holds 5 to 15 (most under 12). Hence the mixed decks (§3.7): with them Flashcards and Alien Match get 8, 14,
  13, 3, 3 and 3 decks (Reception to Year 5), Rocket Countdown 4, 10, 5, 0, 1 and 0, Word Lab's spelling 1, 1, 1 and
  none from Year 3. Rocket Countdown and Word Lab for the older years need more number, typed and spelling questions
  (AI drafting, YG3, could make them; the owner decides).
- **API size.** player-api gains about four routes (start, answers, finish, list). If its package or cold start grows
  too much, plays can move to their own function later. **[UNVERIFIED]**, measured in MG1.
- **Effort.** About nine phases, two of them large; roughly the size of Stage AB plus AS.
