# PG2: Colony Run, one player, on the television

The owner plays World 1's three levels on the PC by the television and says whether the game is right
([scope §3 and §8](../plan/scope-platform-game.md#8-phases-stage-pg), [ADR-0065](../decisions/0065-colony-run-platform-game.md)).

## Before playing

1. Dispatch the family release, as for the other phases.
2. In the admin, on the **Games** page: add **Colony Run**, give it a deck (its topics and school years, as for the
   other games; any question type but typed answers), turn it on and publish.
3. On the PC by the television, Wii Remote mode must be on (Settings). Colony Run's card shows on Home only there.

## Controls

- **Keyboard**: ← → to run, Space (or ↑) to jump, Esc or P to pause. The question panel works as in the other games.
- **A remote held sideways** (the + pad on the left): the pad runs, **2** jumps, **+** pauses. At a question the pad
  turns with the remote (so ← → ↑ ↓ are as you hold it) and **2** presses.
- **With a Nunchuk**: the stick runs, **A** jumps.

## What to try

| # | Try | Result |
|---|---|---|
| 1 | The start screen: pick an astronaut and a level; the choice is remembered next time | |
| 2 | Run and jump through Level 1, "Out of the airlock"; the level is not too hard or too easy for the children | |
| 3 | A gate stops you and asks a question; a right answer opens it with a cheer | |
| 4 | A wrong answer gets the usual help and tries; after the last try the gate still opens | |
| 5 | A star crystal (above the path) asks a bonus question; the stars at the top count the right answers | |
| 6 | Land on an alien (it whooshes away); walk into one (a bump, no harm) | |
| 7 | Fall into a crater: you come back at the last beacon you passed | |
| 8 | Pause (Esc, P or +): Carry on, and Save and exit | |
| 9 | The airlock at the end: the stars earned; Next level, Play again, Home | |
| 10 | Levels 2, "Walkway hop", and 3, "The long ridge" | |
| 11 | The question is read aloud; the sounds are right and not too loud | |
| 12 | The best shows on Home's card and on My progress as "Best: n stars" | |
| 13 | It runs smoothly on the television (no stutter when running or at the camera's turns) | |

Checked before the gate (not a substitute for this run): a level played to the end by keyboard (with and without
reduced motion) and by a fake remote with a Nunchuk in Playwright, with axe scans of each screen; the answers judged
by the server and counted in `SUM#` (API tests); every level finishable with the tuned jump (unit test); screenshots
at 1920×1080 looked over by Claude.

## The owner's answer

| When | Answer |
|---|---|
| 2026-12-12 | Approved after playing it: "okay i love it", then "yeah all approved". Rows 1-13 were not reported one by one. New asks: sprint, double jump, a spin attack by shaking the remote, a health bar, tougher aliens and a quick drop |
