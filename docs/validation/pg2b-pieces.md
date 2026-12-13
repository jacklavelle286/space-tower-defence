# PG2B: Colony Run's level pieces, on the television

The owner plays World 1's three levels, now redrawn with the new pieces, on the PC by the television, and says whether
the pieces and their art are right ([scope §3.5 and §5](../plan/scope-platform-game.md#35-more-moves-hearts-and-level-pieces-pg2a-pg2b),
[ADR-0065](../decisions/0065-colony-run-platform-game.md)). The numbers (how high a pad throws, how floaty low gravity
is, how fast the walkways move) are assumptions to tune here.

## Before playing

1. Dispatch the family release, as for the other phases.
2. Nothing to change in the admin.
3. On the PC by the television, Wii Remote mode must be on (Settings).

## The new pieces

![The new pieces' art](pg2b/pieces.png)

| Piece | What it does |
|---|---|
| Bounce pad (gold, with an arrow) | Step on it: it throws you high, and gives the double jump back |
| Low gravity (violet haze with bubbles) | You float: jumps go much higher and falls are slow |
| Crumbly floor (pale, cracked) | A zoom down breaks it and drops you through; sometimes a crystal is hidden below |
| Cracked rock (purple block) | A zoom down onto it, or a spin beside it, breaks it |
| Moving walkway (jets and arrows) | Slides to and fro and carries you |
| Falling walkway (hazard stripes) | Shakes when you land on it, then drops; it comes back |
| Oxygen bubble (a heart inside) | Touch it: a heart back |
| Combo | Jump on three aliens without touching the ground: a heart back |
| Point to grab | Point the remote at a star crystal and press B (or click it): a beam pulls it in |

![A hidden room under crumbly floor](pg2b/hidden-room.png)

![Floating in low gravity](pg2b/low-gravity.png)

## What to try

| # | Try | Result |
|---|---|---|
| 1 | The art of each piece (the picture above and in the game) looks right in the house style | |
| 2 | Level 1: the bounce pad on the low block just after the start throws you up to the bubble; it is fun, not too high | |
| 3 | Level 1: zoom down onto the crumbly floor after the first gate; drop into the hidden room, get its crystal, and jump out | |
| 4 | Level 1: ride the moving walkway across the wide crater; waiting for it is easy | |
| 5 | Level 2: the low-gravity patch over the crater: floaty, and fun | |
| 6 | Level 2: the falling walkways in a crater: they shake first, then drop; there is time to get across | |
| 7 | Level 2: three aliens in a row: jump from one to the next for a combo (a heart back) | |
| 8 | A cracked rock breaks with a spin or a zoom down | |
| 9 | An oxygen bubble gives a heart back when you have lost one | |
| 10 | Point the remote at a star crystal you cannot reach and press B: the beam pulls it in and asks its question | |
| 11 | Level 3 with everything mixed in, to the airlock; not too hard for the children | |
| 12 | It still runs smoothly on the television | |

Checked before the gate (not a substitute for this run): each piece unit tested (`pieces.test.ts`); every level still
finishable with the plain run and jump, and again with every crumbly floor and rock broken (no hidden place without a
way out); a crystal pulled in by pointing a fake remote and pressing B, then answered by the remote, in Playwright;
the earlier journeys (a level to the airlock by keyboard and by remote, every move) still pass; screenshots at
1920×1080 of each piece looked over by Claude.

## The owner's answer

| When | Answer |
|---|---|
| | |
