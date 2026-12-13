# PG4: Colony Run for two astronauts, on the television

The owner and a second child play World 1 together on the PC by the television, with two Wii Remotes through the
DolphinBar, and say whether two players work ([scope §3.3 and §6](../plan/scope-platform-game.md#33-two-players),
PD4, PD6). This is also the check moved here from PG0: **two real remotes read at once through the bar**. The camera's
zoom and how far apart the two can get are assumptions to tune here.

## Before playing

1. Dispatch the family release, as for the other phases.
2. Nothing to change in the admin.
3. On the PC by the television, Wii Remote mode must be on (Settings).
4. Sync a **second remote** to the DolphinBar (in mode 4, the same as the first): press its red sync button, or 1 and
   2 together, near the bar. The first remote stays as it is. Chrome was allowed the bar's slots when the first remote
   was set up, so nothing should need allowing again; if the second remote never lights player 2's light, say so.

## How two players work

![The start screen for two](pg4/start-two.png)

- **Start screen**: choose **2 players**, then player 2's astronaut (any but player 1's) and **player 2's school
  year**. Player 2 plays as a guest: their questions are for their own year, and their answers are not saved anywhere.
- **The level**: both astronauts start together. The second remote's light 2 comes on. Each runs with their own
  remote (or player 2 on the keyboard: A D run, W jumps, Q sprints, E spins, S zooms down).

![Two astronauts, each with their number](pg4/together.png)

- **Gates take turns**: the first gate is player 1's, the next player 2's, and so on. A closed gate shows a 1 or 2 in
  that player's colour (amber for 1, pink for 2). The question panel says whose question it is, is ringed in their
  colour, and **only answers to that player's remote**.

![Player 1's question, ringed in amber](pg4/question-1.png)

- **Crystals**: whoever reaches a crystal (or pulls it in with their own remote's pointing and B) answers it.
- **Hearts**: each has their own three. A right answer gives a heart back to whoever answered.
- **Staying together**: the camera frames both and zooms out as they spread. One who falls into a crater, or runs out
  of hearts, comes back beside the other. One left more than 18 tiles behind floats up beside the other.
- **Leaving and coming back**: pause (+, Esc or P) and press **Player 2 leaves**; player 1 carries on with every gate.
  Player 2 comes back by pressing a button on their remote (or a key), or **Player 2 joins** in the pause.
- **The end**: whoever reaches the airlock ends the level. Player 1's stars are saved as before; the finish says how
  many player 2 got right, and that is not saved.

## What to try

| # | Try | Result |
|---|---|---|
| 1 | **Two real remotes at once**: with 2 players chosen, the second remote lights player 2's light, and both astronauts move, each by its own remote, at the same time | |
| 2 | The start screen for two is clear: 2 players, player 2's astronaut, player 2's school year | |
| 3 | Player 2's questions are right for the school year chosen | |
| 4 | Gates take turns, and the 1 or 2 on each gate is easy to see | |
| 5 | At player 2's question, player 1's remote cannot answer it (and the other way round) | |
| 6 | Each remote rumbles for its own astronaut (a bump, a stomp, its own gate opening) | |
| 7 | The camera keeps both on the screen and the zoom feels right; being brought up beside the other is not confusing | |
| 8 | A fall, or running out of hearts, brings that astronaut back beside the other | |
| 9 | Player 2 leaves from the pause, and comes back by pressing on their remote | |
| 10 | Player 2 on the keyboard instead of a second remote (W A S D) | |
| 11 | A whole level for two, to the airlock; the finish says each one's right answers | |
| 12 | One player alone still plays as before (1 player on the start screen) | |
| 13 | It still runs smoothly on the television with two | |

Checked before the gate (not a substitute for this run): the server draws a guest's questions for their own school
year, keeps them apart (`g-01` …) and never takes or counts their answers (API tests); the remote service opens a second
remote from the bar's other slots only while two play, lights it as player 2, keeps its presses from the page except at
player 2's question, and rumbles each remote on its own (unit tests); two astronauts' moves, hearts, turns, falls and
being carried (`players.test.ts`), the camera (`camera.test.ts`), the screen (`ColonyRun.test.tsx`: the guest's answers
never posted); in Playwright, a level for two finished with two fake remotes through two slots, each gate answered by
its own player's remote, the other remote shown to do nothing to the panel, axe clean; the earlier journeys still
pass; screenshots at 1920×1080 looked over by Claude. Not checked before the gate: two **real** remotes at once (only
the owner can, item 1).

## The owner's answer

| When | Answer |
|---|---|
