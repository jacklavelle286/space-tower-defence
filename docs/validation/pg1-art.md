# PG1: World 1's art for Colony Run

The owner looks at the new art and approves it, or says what to change
([scope §4](../plan/scope-platform-game.md#4-the-art), [ADR-0065](../decisions/0065-colony-run-platform-game.md)).
Nothing here is in the game yet: PG2 builds the game that uses it.

## How to look at it

1. **The level put together**: [pg1/scene.png](pg1/scene.png) shows the pieces as a level would, at the game's size
   (1920 × 1056, 64-pixel tiles): the sky, hills and near layer, the ground with a crater, two walkways, a beacon on
   and one off, a crystal, a closed gate, the airlock, Nova running, Pip jumping, and two aliens.
2. **Every astronaut's moves**: [pg1/cast.png](pg1/cast.png). For each astronaut, left to right: the idle (the
   battle idle, kept), the six run frames, jump, fall and bump. The bottom row is the aliens' walk frame 01.
3. **Moving, one piece at a time**: open `docs/art/gallery.html` in Chrome and pick the **astronauts** family (the
   `-l1-run`, `-jump`, `-fall` and `-bump` entries) and the **worlds** family. Animations play in the gallery.

## What is new

| What | Frames | Notes |
|---|---|---|
| Six astronauts' run, jump, fall and bump | 54 | Nova, Pip, Juno, Orion, Mira and Sol at suit level 1, made from each one's idle frame 01 so they look the same as in the battle game. They face right; the game mirrors them for left |
| The Moon's three layers | 3 | Far: stars, nebula and a blue home planet. Middle: ridges with the colony far off. Near: dust, craters and rocks. Each repeats across the screen's width without a seam |
| The Moon's tiles | 11 | The ground (lavender with a pale crust; two variants of the top and the inside, mixed so no grid shows), its ends and crater walls, and a floating walkway (the colony's metal, so it is told from the ground; you jump up through it) |
| Question gate | 9 | Closed (the force field shimmers, 4 frames), opening (it sinks into its base, 4 frames), open. Four tiles tall, higher than a jump |
| Beacon (checkpoint) | 5 | Off, and on (the lamp's glow breathes, 4 frames) |
| Star crystal | 10 | The crystal (bobs and glints, 4 frames) and the pop when it is collected (6 frames) |
| Level end | 2 | The colony's airlock, closed and open |

**The aliens' walks, checked side-on:** they are drawn three-quarter on and facing right, as the astronauts are, and
they read as side-on on a ground line beside the astronauts (cast.png's bottom row), so none needs a new walk.

## What to check

| # | Look at | Result |
|---|---|---|
| 1 | Each astronaut's run: do the legs and arms read as running? | |
| 2 | Jump, fall and bump: clear which is which, and the bump looks like a knock, not a hurt? | |
| 3 | The three layers: is it the Moon, and is the planet, the far-off colony and the nebula right? | |
| 4 | The ground and walkways: can you tell the walkway (jump through) from the ground (solid)? | |
| 5 | The gate: does it look like something that opens when you answer? | |
| 6 | Beacon, crystal and airlock | |
| 7 | The aliens beside the astronauts: right as they are? | |

## The owner's answer

| When | Answer |
|---|---|
| 2026-12-12 | Approved, every row as drawn: "i love the art keep going" |
