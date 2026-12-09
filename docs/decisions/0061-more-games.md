# 0061. Four more games on one question bank, one registry and one learning record
Status: Accepted (decisions D1-D10 confirmed by owner 2026-12-08: "all as recommended"; gates MG0 to MG8 approved,
the last on 2026-12-09; the MG8 playtest notes are to follow and may change game options) · Date: 2026-12-08

Context: backlog B-6 (owner, 2026-12-05) asks for four games beside tower defence: Mission Flashcards, Alien Match,
Rocket Countdown and Word Lab. The owner set four rules: assets by category and never tied to one game; made in one
click in the admin; a game registry; one learning record. The owner chose to build them on `family` (2026-12-08).
Today questions reach a child only through a run's slots, and attempts reach the learning record (`SUM#`) only
through the run ops route [VERIFIED api/shared/selection/plan.py, the R11 handler]. R15 speech needs a `runId` and
`slotId` [VERIFIED contracts/schemas]. Scope: [scope-more-games.md](../plan/scope-more-games.md).

Decision [CONFIRMED by owner at the MG0-MG8 gates; D1-D10 confirmed 2026-12-08]:
1. **After the freeze** (D1). Stage MG follows Phase 74. MG0 (this ADR and the contracts) may be done during 72-73.
   Everything is additive: new item kinds in the existing `game` table, new game-data files, new routes. *Changed by
   the owner, 2026-12-08 ("approved, start MG1 now"): MG1 is built before the freeze; it stays additive.*
2. **One bank** (D2). Questions come from the published bank by topic, school year and type. No per-game sets.
3. **Plays.** One go at a game is a PLAY item (`U#<sub>` / `PLAY#<playId>`), with GAME (bests) and CARD
   (Flashcards' boxes) beside it. The SESSION lease covers plays: one device at a time per account.
4. **Both judge** (D3). The browser gets each question in the run pack's allow-listed form and judges at once;
   the server judges again and records its own verdict.
5. **One learning record** (D8). Every answered question in every game adds to the same `SUM#<subject>#<topic>`
   counters, in the transaction of the answer batch that resolves it (as a run's slot; MG1). Alien Match counts a
   made pair, not a wrong turn-over.
6. **The registry** is game data: `game-data/games/<version>.json`, create-only, named by its own pointer
   `game-data/games/current.json`, not by a field in `current.json`: today's readers refuse unknown keys [VERIFIED
   api/shared/game_data.py:150-169], so a field there would break a rollback to any older release. A play pins the
   version it started with. Game IDs and the types each game can draw are fixed in code; the registry turns games on, gives decks and options (bounds in `limits.json` `games`) and
   approved pictures by kind. *MG2:* the draft is one content item (`GAMES/DRAFT`); the publisher's `publishGames`
   (synchronous) refuses a deck of a game that is on with too few questions for one of its years, writes
   `games/g<n>.json`, then moves the pointer, and keeps each version's pictures (`GAMES/V#<v>`) so the library never
   deletes one a pinned play may show. Make it for me takes each game's subjects and adds a mixed deck per subject
   and year where no single topic is deep enough [PROPOSAL until the MG2 gate].
7. **Pictures** (D7). Two new kinds, `card` and `rocket`. Letter aliens are ordinary aliens with a letter drawn by
   code. *MG4:* `card` is in (256×256); Alien Match deals only questions whose answer fits a card and counts
   deck depth in card pairs [ASSUMPTION until the MG4 gate]. *MG5:* `rocket` is in, 256×256.
8. **Young players** (D4): no fail state; Rocket Countdown always launches and the timer only decides how high;
   Years 1-2 get a longer countdown. **Flashcards** (D5): three boxes per child per question, due again in 0, 1 and
   3 days. *MG3:* a missed card says it will come back and goes to the back of the deck (its next
   try is attempt 2 or 3 of the same item), rather than the panel's try-again at once; a deck draws the cards due or
   new first; Save and exit ends the deck (cards not answered keep their box); games start at the child's own year
   (Easy) [ASSUMPTION until the MG3 gate]. *MG5:* the young countdown is for Reception to Year 2 (D4 names Years
   1-2; Reception is younger still), pinned on the play at its start; heights are places, not numbers
   [ASSUMPTION until the MG5 gate]. *MG8:* every game is played to the end by keys alone, with and without reduced
   motion, axe clean; whether the countdown is too much pressure is the MG8 playtest's question.
9. **Word Lab** (D6): spelling first with existing types (MG6); a new PUNCTUATE type in its own phase (MG7). *MG6:* spell it plays
   ARRANGE LETTERS as catching letter aliens (floating in place), checked when the spaces are full; other questions
   of a Word Lab deck use the learning panel [ASSUMPTION until the MG6 gate]. *MG7:* PUNCTUATE is a seventh
   interaction type: a sentence's words, a gap after each word that does not already end in a mark, and 2 to 4 marks
   offered by name (stop, comma, question, exclaim); its answer is `n=mark` pairs in sentence order (`"3=comma;6=stop"`),
   so both checkers judge it by exact equality, with shared fixtures both test suites run. It is played in the learning
   panel (tap a gap, then a mark; or type the mark), drafted by AI only for topics whose C19 types list PU, and Word
   Lab's punctuate decks draw it, fix decks it with multiple choice and put in order. Speech marks, apostrophes and
   capital letters are not marks in v1 [ASSUMPTION until the MG7 gate].
10. Badges across games later (D9); the schools platform gets a port later, never a merge (D10).
11. Routes R77-R82 are reserved in the scope (§3.8), not in `contracts/routes.json`, which must match the deployed
    routes; each goes in with the phase that builds it.

Alternatives:
- A per-game question set: duplicates the bank and its review; a question would have to be approved per game.
- Only the browser judges: simpler and instant, but the learning record would trust the browser, unlike runs.
- A new table for plays: not freeze-safe without a plan-guard exception, and nothing needs it.
- Games inside runs (a "flashcard wave"): ties every game to the run's slot plan and waves.

Consequences:
- player-api gains three routes and R15 a second form; admin-api three routes; the publisher a registry action.
- "Done 40 times tables" in My progress mixes tower-defence and sprint answers; My progress says so.
- About nine phases (MG0-MG8), two of them large.
- Resets also delete PLAY, GAME and CARD items.
