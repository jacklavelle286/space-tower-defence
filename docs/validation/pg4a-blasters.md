# PG4A: Colony Run's power-ups, the blasters, on the television

The owner (and a second child, for two players) plays World 1 on the PC by the television and says whether the
power-ups work and are fun ([scope §3.6](../plan/scope-platform-game.md#36-power-ups-pg4a-pg4b-pg4c), PD20–PD26). This
is the first of three power-up phases: the supply pods, the rules, and the six blasters. The moving power-ups (PG4B)
and the protections (PG4C) come after this gate. Every number (speeds, how long a freeze lasts, how many shots are out
at once) is an assumption to tune here.

## Before playing

1. Dispatch the family release, as for the other phases.
2. Nothing to change in the admin.
3. On the PC by the television, Wii Remote mode must be on (Settings). A second remote for two players, as at PG4.

## How power-ups work

- **Supply pods**: metal crates with a lit window, floating two tiles above the ground. Jump under one and bump it
  with your head (or zoom down onto it): a capsule pops out, slides off the way you face, and lands on the ground just
  ahead. The pod goes dark. Run into the capsule to take its power-up. World 1 has 13 pods; each level holds a
  different mix.

![A supply pod, lit](pg4a/pod.png)

![A capsule popping out of a bumped pod](pg4a/capsule.png)

- **One at a time**: a new power-up replaces the one held. The suit turns the power-up's colour, and the bar says which
  one is held.
- **Fire**: a **tap** of the sprint button (**1** on a remote held sideways, **C** with a Nunchuk, Shift on the
  keyboard, Q for player 2). Holding it still sprints.
- **Getting hit**: an alien's bump takes the power-up **instead of a heart**. With no hearts left the power-up goes
  too, and every level starts without one.
- **Right answers**: a right answer at a **star crystal** drops a power-up over the astronaut's head, the six in turn.
- **Two players**: each holds their own; whoever touches a capsule first gets it. Nothing one fires hurts the other.

## The six blasters

| Blaster | Colour | What it does |
|---|---|---|
| **Plasma blaster** | orange | A ball that bounces along the ground. One hit to an alien; it breaks a cracked rock. Two out at once. |
| **Frost blaster** | icy blue | A ball that freezes an alien into a block of ice for 5 seconds. The ice does no harm and can be stood on as a step. A zoom down onto it shatters it (the alien goes back to its portal, however tough). |
| **Bubble blaster** | aqua | A slow bubble that drifts ahead and rises. The alien it touches floats up and away; jump on the bubble for a big bounce. |
| **Orbit disc** | green | A ring that flies 5 tiles out and comes back to you, hitting aliens both ways. A wall turns it back early. |
| **Comet lobber** | gold | A comet thrown up and over, in an arc. Two hits to any alien it passes; it breaks crumbly floor or a cracked rock where it lands. |
| **Tractor beam** | violet | Tap fire to lift the nearest alien ahead up over your head, and tap again to throw it, knocking out the aliens in its way. With the remote: **point at an alien and press B** to lift it. |

![The plasma blaster](pg4a/plasma.png)

![The frost blaster's ball on its way](pg4a/frost.png)

![The bubble blaster](pg4a/bubble.png)

![The orbit disc coming back](pg4a/orbit.png)

![The comet lobber](pg4a/comet.png)

![The tractor beam holding an alien](pg4a/tractor.png)

## What to try

| # | Try | Result |
|---|---|---|
| 1 | Bumping a pod from below with a jump is easy, and the capsule landing just ahead is easy to collect | |
| 2 | The suit colour and the name in the bar make it clear which power-up is held | |
| 3 | Fire on a tap of 1 (sideways) or C (Nunchuk) feels right, and holding it still sprints | |
| 4 | The plasma blaster: bouncing balls, aliens hit, a cracked rock broken | |
| 5 | The frost blaster: an alien frozen, stood on as a step, shattered with a zoom down; 5 seconds feels right | |
| 6 | The bubble blaster: an alien floats away; a jump on its bubble bounces high | |
| 7 | The orbit disc: out and back, hitting both ways | |
| 8 | The comet lobber: an arc over things; crumbly floor broken where it lands | |
| 9 | The tractor beam with the remote: point at an alien, B lifts it, 1 or C throws it | |
| 10 | A bump takes the power-up and not a heart, and that is clear when it happens | |
| 11 | A right answer at a star crystal drops a power-up | |
| 12 | Two players: each has their own; shots never hurt the other | |
| 13 | Too easy now? (Should power-ups last until hit, as now, or wear off?) | |
| 14 | It still runs smoothly on the television with shots flying | |

Checked before the gate (not a substitute for this run): the pods, capsules, holding and losing a power-up, and each
blaster's rules (`powers.test.ts`: 27 tests, the levels' pods each bumpable from the ground below, every blaster in
World 1); the screen's bar, words and rumble, and a right answer at a crystal dropping one (`ColonyRun.test.tsx`);
World 1's levels still finishable with the pods in place; the art against the catalogue; in Playwright, a pod bumped
and its capsule taken by keyboard and by a fake remote with a Nunchuk, the plasma blaster fired and hitting, a bump
taking the power-up and not a heart, an alien lifted by pointing and B and thrown, the frost blaster freezing an alien,
axe clean with a power-up held; the earlier journeys still pass, and the Colony Run ones also with the CPU slowed 8
times; screenshots at 1920×1080 looked over by Claude.

## The owner's answer

| When | Answer |
|---|---|
| | |
