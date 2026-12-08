# MG8: the four games by keys, axe and reduced motion

[build-phases.md Phase MG8](../build-phases.md#phase-mg8--keys-accessibility-and-the-playtest). The Phase 68 method
([phase-68-keyboard.md](phase-68-keyboard.md)) applied to Stage MG's four games, 2026-12-08. The playtest is a separate
sheet: [playtests/MG8.md](playtests/MG8.md).

## Run it

```sh
cd web/player && npx playwright test -c playwright.local.config.ts games.spec alien-match rocket-countdown word-lab
```

Against the player's development server (fake sign-in, in-memory API, the made-up registry and decks in
`src/dev/fakePlays.ts`; no account, no AWS). About 45 seconds. **CI runs every local journey on every push** (the
`a11y` job), these included, and keeps `test-results/axe-summary.jsonl` as the `a11y-results` artefact.

## What it proves (2026-12-08: 11 game journeys pass, 38 scans of 20 game screens)

Each journey starts from a new player's profile and plays a whole deck by keys only, pressing nothing with the mouse.
Each runs twice: once as it is and once with reduced motion asked for (`MOTIONS` in `e2e/local/a11y.ts`), so every
game is also played to the end with its motion off. One Tab walk per game screen checks that every stop shows a focus
ring.

| Game (journey) | By keys | Reduced motion | Tab walk |
|---|---|---|---|
| Mission Flashcards (`games.spec.ts`) | Home's games row, the deck chooser (Esc back, Enter in), six cards by number keys, a missed card back last, the boxes on the finish, Home's best, My progress | The sparkle on a right answer is not drawn | A card in the panel |
| Alien Match (`alien-match.spec.ts`) | The grid is one tab stop; arrows, Home and Enter turn the cards; all six pairs found; Home's best | The cards do not lift (no transition) | The grid |
| Rocket Countdown (`rocket-countdown.spec.ts`) | Start, three typed sums (fuel 1 to 3), the young countdown run out on Playwright's clock, lift-off, Home's best | The rocket does not fly up and its flame does not flicker: it is simply there | A question |
| Word Lab, spell it (`word-lab.spec.ts`) | Six words: a letter caught by pressing it, a sound tile ("sh") by Tab, the arrows and Enter; Home's best | The letter aliens stand still | A word |
| Word Lab, punctuate it (`word-lab-punctuate.spec.ts`) | Year 3: six sentences; gaps by Tab and arrows, marks typed or chosen with Enter; a miss put right with Backspace | The sparkle is not drawn | A sentence |
| Word Lab, fix it (`word-lab-punctuate.spec.ts`, new) | Year 4: the fix deck, three sentences to punctuate and three word questions by number key, mixed; "6 questions right"; Home | (run once, with motion) | (the panel, as above) |
| **axe**, WCAG 2.0/2.1 A and AA rules, every new screen | | | **0 findings at any level** (moderate and minor included) |

The 20 screens scanned: Home with the games row, the deck chooser, a flashcard, a missed card, the Flashcards finish,
My progress with a game; the Alien Match grid, two cards up, its finish; the Rocket Countdown start, a question,
lift-off; a Word Lab word, a word spelled, the spell finish, a sentence, a sentence tried, the punctuate finish, a word
question, the fix finish.

## Fixed in this pass

Nothing needed fixing: every game's journey already passed by keys and axe at its own gate (MG3 to MG7). This pass
added what those gates did not check: a reduced-motion run of every game (only Word Lab's spell journey had one), a Tab
walk on each game screen, and a journey for the fix deck.

## Keyboard map (the games)

| Game | Keys |
|---|---|
| Every game | Tab and Shift+Tab move; Enter or Space presses; Esc closes the deck chooser |
| Mission Flashcards, and the panel in Word Lab | 1 to 4 choose an option; Check; Continue or Next card |
| Alien Match | Tab to the grid, then the arrows, Home and End move between the cards; Enter turns one over |
| Rocket Countdown | Type the answer in its box; Enter checks it and brings the next question |
| Word Lab, spell it | Press a letter to catch it, anywhere on the screen; Backspace lets the last one go; a sound tile by Tab to the aliens, the arrows and Enter |
| Word Lab, punctuate it | Tab to the gaps, the arrows move between them; type `. , ? !` to put a mark in, Backspace or Delete to take it out, or Enter to choose from the marks |

## What this does not cover

- **A screen reader.** axe checks names, roles and live regions; nobody has listened to a game with NVDA or VoiceOver
  [UNVERIFIED: the owner can try one game with VoiceOver or NVDA; not a gate item].
- **The real registry and art.** The journeys use the made-up registry and decks; the live ones are checked in the
  playtest.
- **The children.** Whether a 5 to 7 year old can play each game, and whether Rocket Countdown's countdown is too much
  pressure (D4), is the playtest's question, not a test's.
