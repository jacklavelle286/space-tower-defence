# PG2A: Colony Run's moves and hearts, on the television

The owner plays World 1 on the PC by the television with the new moves and the hearts, and says whether they feel
right ([scope §3.4 and §3.5](../plan/scope-platform-game.md#35-more-moves-hearts-and-level-pieces-pg2a-pg2b),
[ADR-0065](../decisions/0065-colony-run-platform-game.md)). The numbers (how fast a sprint is, how high the double
jump goes, how hard a shake must be) are assumptions to tune here.

## Before playing

1. Dispatch the family release, as for the other phases.
2. Colony Run is already on the Games page from PG2; nothing to change in the admin.
3. On the PC by the television, Wii Remote mode must be on (Settings).

## Controls

| Move | Remote held sideways | With a Nunchuk | Keyboard |
|---|---|---|---|
| Run | the + pad | the stick | ← → |
| Jump (press again in the air to jump again) | 2 | A | Space or ↑ |
| Sprint (hold while running) | 1 | C | Shift |
| Spin (hits an alien beside you) | shake the remote | shake the remote or the Nunchuk | X |
| Zoom down (in the air) | the pad's down, as you hold it | Z | ↓ |
| Pause | + | + | Esc or P |

## What to try

| # | Try | Result |
|---|---|---|
| 1 | Hold C (or 1) while running: the astronaut runs faster, and still stops where you want | |
| 2 | Jump, then press A (or 2) again in the air: a second, smaller jump, once a jump | |
| 3 | Shake the remote: the astronaut spins with a ring, and an alien beside you gets hit. A gentle wave does not spin; a real shake does | |
| 4 | Jump, then press Z (or the pad's down): the astronaut stops, then zooms straight down with a thud | |
| 5 | The three hearts at the top. Walk into an alien: a heart goes, the remote buzzes, the astronaut flashes for a moment | |
| 6 | Lose all three: "Out of hearts", back at the last beacon with three hearts again; stars and open gates are kept | |
| 7 | A right answer at a gate gives a lost heart back | |
| 8 | Bigger aliens with pink dots above them: each dot is a hit left. A jump onto one takes a dot; a zoom down onto one takes two; a spin takes one | |
| 9 | The remote buzzes on a hit, on landing on an alien, and when a gate opens; it is not too much | |
| 10 | Gates: you cannot jump over a closed gate (its blue field goes up to the sky) | |
| 11 | The three levels are still fun with all of this, and not too easy now | |
| 12 | It still runs smoothly on the television | |

Checked before the gate (not a substitute for this run): every move by keyboard and by a fake remote with a Nunchuk
in Playwright (sprint, double jump, spin by a shake, zoom down, losing every heart and finishing the level, the
remote's rumble), with and without reduced motion, also with the browser slowed 8 times; the moves, hearts and
tougher aliens unit tested; every level still finishable with the plain run and jump; the accelerometer and rumble in
the Wii driver's tests; screenshots at 1920×1080 (the spin ring, the hearts, a tough alien's dots, a gate's field)
looked over by Claude.

## The owner's answer

| When | Answer |
|---|---|
| 2026-12-13 | Approved after playing it: "works amazingly!". Rows 1-12 were not reported one by one; the numbers are kept |
