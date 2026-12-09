# Playtest MG8: the four games (Stage MG)

Protocol: [I §I.5](../../plan/I-validation.md#i5-child-playtest-protocol-ages-57). Focus for MG8: the four games on
Home's games row (Mission Flashcards, Alien Match, Rocket Countdown, Word Lab), and the risk the plan left for this
playtest: time pressure at 5 to 7 in Rocket Countdown (D4,
[build-phases.md Phase MG5](../../build-phases.md#phase-mg5--rocket-countdown) "Risks").

**No names, no dates of birth, no photos, no recordings of the child.** Write "child A, Year 2". Only the school year
and the session code go in this file. Do not copy the child's answers beyond what the game already records (I.5.4).

Status: **in progress**: the owner's first findings (2026-12-09) are in the table at the end; the sessions and observations are **[UNVERIFIED]** until the owner fills them.

## The build

The live game on `aliens.jackgl.com` after a release that includes MG7 (or later), with the games turned on and their
decks set on the admin's Games page. Each child plays on their own account, set to their own school year.

| Check before the first session | Done |
|---|---|
| Released (the release number goes here) | |
| Each game on, with at least one deck for each child's school year | |
| Alien Match: card pictures drawn and approved; Rocket Countdown: a rocket drawn and approved | |
| Word Lab: a spell deck for the younger child; a punctuate or fix deck for a child in Year 3 or above, with a few approved PUNCTUATE questions | |

## Before each session (I.5.1)

| Check | Done |
|---|---|
| A grown-up sits with the child for the whole session | |
| Asked in plain words: "We're testing the games, not you. You can stop whenever you like." | |
| Short: up to about 20 minutes at age 5, 30 at age 7 [ASSUMPTION], inside normal screen-time rules | |
| No treats or praise tied to winning or answers; praise effort and playing | |

## Sessions

| Session | Child | School year | Date | Games played | Laptop, tablet or phone; browser | Length (min) | Stopped because |
|---|---|---|---|---|---|---|---|
| MG8-1 | child A | | | | | | |
| MG8-2 | child B | | | | | | |

## Observations

Note what was **hard, slow or confusing**, in the child's words where you can.

| # | Game | Observe | Child A | Child B | Feeds |
|---|---|---|---|---|---|
| 1 | All | Do they find the games row on Home without help? Do they understand the deck chooser? | | | MG3 |
| 2 | Mission Flashcards | A missed card says it will come back: do they understand, and notice it come back at the end? The boxes on the finish: meaningful or ignored? | | | D5; ADR-0061 item 8 |
| 3 | Alien Match | Do they understand question cards and answer cards? Do they remember where cards were? Too many cards (6 pairs by default, 8 at most)? | | | MG4 pairs option |
| 4 | Rocket Countdown | **The countdown: does it stress them, rush them into guesses, or excite them?** Are the countdowns about right (by default 1:30 for Reception to Year 2, 1:00 from Year 3; set on the Games page)? Can they type the numbers? | | | D4; `youngCountdownSeconds` |
| 5 | Rocket Countdown | Do they understand that more right answers make the rocket fly higher, and that it always launches? | | | D4 |
| 6 | Word Lab, spell it | Can they catch the floating letters (tap or press)? Sound tiles such as "sh": found? | | | MG6 |
| 7 | Word Lab, punctuate or fix | Tap a gap, then a mark: obvious? Do they know the marks' names? | | | MG7 |
| 8 | All | Which game do they ask to play again? Which do they skip? | | | Stage MG |
| 9 | All | When and why they stop | | | C17.5 |

## Findings, sorted (I.5.5)

Each finding becomes a fix in this phase, an option change on the admin's Games page (no code), or a backlog item. A
number change to a game option is a registry change (published, never an edit of a published one).

| Finding | Fix, option change or backlog item | Where it lands |
|---|---|---|
| Owner, 2026-12-09: the deck chooser ran off the screen (its top and its Back button cut off) with a deck for every topic | Fix: every dialog scrolls inside the window; the chooser keeps its heading and Back in place and lays the decks out in columns that scroll | `shell.css`, `GameRow.tsx` |
| Owner, 2026-12-09: Rocket Countdown looks bad (a thin sky, a small panel, a lot of empty screen) | Fix: the sky grows with the window (its sizes in em), the start and end panels fill its height; on a phone the sky is smaller | `rocket-countdown.css` |
| Owner, 2026-12-09: a child should not have to click the box before typing | Fix: a key typed anywhere goes to the answer (a typed answer's box, or a choice's number), and the focus with it; the question still has the focus first | `typeAnywhere.ts`, `TypedArea.tsx`, `ChoiceArea.tsx` |
| Owner, 2026-12-09: the question covered the game behind it (Flashcards) | Fix: in Flashcards and Word Lab the question sits in the page under the deck's name and count, as in Rocket Countdown, not over a dimmed screen | `flashcards.css`, `word-lab.css` |
| Owner, 2026-12-09: "We couldn't save the end of the deck" every time (Flashcards, live) | Fix: player-api's role could not `dynamodb:BatchGetItem` on the game table. A Flashcards finish reads the deck's cards in one batch, so it was refused (AccessDenied, a 500 `ClientError` in R79's log, every finish since MG3); so were resuming a deck and R78. [VERIFIED: the player-api log, 5 finishes refused 2026-12-08/09; main.tf]. The action added under the same `U#*` condition, with a Terraform test that fails without it. Reaches live with the next release (the plan shows the role's policy changed in place) | `infrastructure/main/main.tf`, `tests/player_api.tftest.hcl` |
