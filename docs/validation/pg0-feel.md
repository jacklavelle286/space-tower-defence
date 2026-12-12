# PG0: Colony Run's feel check on the television

The owner plays the grey-box level on the PC by the television and says whether the run and jump feel right
([scope §8](../plan/scope-platform-game.md#8-phases-stage-pg), [ADR-0065](../decisions/0065-colony-run-platform-game.md)).
The boxes are placeholders: orange is player 1, teal player 2, purple an alien. The art comes in PG1.

## How to open it

1. Close any tab with the game open (a remote is read by one page at a time).
2. In a terminal: `cd web && npm run dev -w player` (Claude may already have it running).
3. In Chrome: <http://localhost:5173/platform-test.html>. The keyboard works at once: player 1 ← → and Space,
   player 2 A, D and W (player 2 joins on their first press).
4. **Remotes**: press **Connect Wii Remotes** and choose the Nintendo device. A remote on its own is held sideways
   (the + pad on the left, 1 and 2 on the right): the + pad moves, **2** jumps. With a Nunchuk: the stick moves, **A**
   jumps. The first remote lights light 1, the second light 2.
5. **A second remote**: sync it to the DolphinBar as the first was (the bar's sync button, then the red button
   inside the remote's battery cover), then press **Connect Wii Remotes** again.

## What to try

| # | Try | Result |
|---|---|---|
| 1 | Run along and stop: quick enough, and does it stop where you mean it to? | |
| 2 | Jump the three steps (1, 2 and 3 high) and the three craters (2, 3 and 4 wide; the last has a platform in it) | |
| 3 | A tap of jump is a small hop; holding it goes higher | |
| 4 | Jump just after running off an edge, and press jump just before landing: both still jump | |
| 5 | Jump up through the light platforms and stand on them; reach the top of the tall wall from the platform beside it | |
| 6 | Land on an alien (it whooshes away and comes back); walk into one (a bump back, no harm) | |
| 7 | Fall into a crater: you come back to where you last stood | |
| 8 | Two players: both move at once, the camera keeps both in view | |
| 9 | Two remotes at once through the DolphinBar | Not tried; moved to PG4 at the gate (2026-12-12) |
| 10 | Frames a second shown on the panel at the television's size (60 is smooth) | 61 in a 2880×1558 window (2026-12-11) |

## The numbers

Move the sliders until it feels right, then press **Copy the numbers** and paste the result to Claude. They become
the game's starting feel. **Back to the start** returns to Claude's first guess. The page remembers your numbers.

| Numbers | When | Notes |
|---|---|---|
| Claude's first guess, unchanged: run 5.5, accel 40, air 0.65, jump 3.2, gravity 34, fall ×1.3, max fall 16, tap 0.45, coyote 110 ms, buffer 130 ms | 2026-12-11 | Owner: "felt great". `DEFAULT_FEEL` stays as it is. Rows 1-9 were not reported one by one |
| The same numbers, unchanged | 2026-12-12 | Played with one remote. Owner: "it worked". 60 frames a second in a 2880×1558 window |
