# PG4B: Colony Run's moving power-ups, on the television

The owner (and a second child, for two players) plays World 1 on the PC by the television and says whether the moving
power-ups and the new level pieces work and are fun ([scope §3.6](../plan/scope-platform-game.md#36-power-ups-pg4a-pg4b-pg4c)).
This is the second of three power-up phases; the protections (PG4C) come next. Every number (how high, how fast, how
long) is an assumption to tune here.

## Before playing

1. **No release for this phase** (PD27, owner 2026-12-24): PG4B and PG4C ship together in one release after PG4C's
   gate. To try PG4B before then, play it from the development server on this PC: `cd web/player && npm run dev`, then
   open http://localhost:5173 in Chrome on the television.
2. Nothing to change in the admin.
3. Wii Remote mode on (Settings), as before; a second remote for two players.

## The six moving power-ups

They come from supply pods and right answers at star crystals, as the blasters do. One is held at a time; a bump takes
it instead of a heart.

| Power-up | Colour | What it does |
|---|---|---|
| **Rocket pack** | red | **Shake the remote** (or X) to blast about 5 tiles straight up, spinning, so aliens on the way are hit. Hold jump to float down slowly. Once until you land. |
| **Moon boots** | grey | Jumps half as high again. Landing from a jump makes a shockwave along the ground: every alien within 2 tiles takes a hit. |
| **Comet dash** | yellow | **Tap fire** (1, C or Shift) to dash about 4 tiles ahead, fast, through aliens (a hit each) and cracked rocks. Once a second. |
| **Shrink ray** | pink | Half the size, and a slower fall. Small enough for a **tunnel** into a **secret room**. A bump makes you your own size again. |
| **Mega suit** | green | Three times the size for 10 seconds: walk right through aliens and cracked rocks. Then it wears off. |
| **Gravity boots** | blue | **Tap fire** to turn gravity over: you fall up and run along the **ceiling rail** upside down. Tap again (or wait 8 seconds) to come down. |

![A small hill with a tunnel at its foot](pg4b/hill.png)

![A shrunk astronaut in the tunnel](pg4b/tunnel.png)

![The secret room found](pg4b/secret.png)

![Upside down on the ceiling rail](pg4b/gravity.png)

![The rocket pack's blast](pg4b/rocket.png)

![The moon boots](pg4b/boots.png)

![The mega suit](pg4b/mega.png)

![A comet dash](pg4b/dash.png)

## The new level pieces

- **Tunnels**: a low burrow in the foot of a small hill. Only a shrunk astronaut fits.
- **Secret rooms**: look like rock until you step in. Each World 1 level has one, with an oxygen bubble.
- **Ceiling rails**: a metal girder high up, with two oxygen bubbles under it, for the gravity boots.

Every level still finishes without any of them.

## What to try

| # | Try | Result |
|---|---|---|
| 1 | The rocket pack: a shake blasts up; holding jump floats down; it feels like a reward, not a surprise | |
| 2 | The moon boots: higher jumps; the shockwave is easy to see and hits the aliens near you | |
| 3 | The comet dash: a tap of fire dashes; through an alien and a cracked rock; once a second feels right | |
| 4 | The shrink ray: small, the tunnel easy to find and run through, the secret room a nice surprise | |
| 5 | The shrink ray: should it also do something with low gravity's haze (left out: what was meant?) | |
| 6 | The mega suit: big and fun; 10 seconds is the right length; "The mega suit wore off" is clear | |
| 7 | The gravity boots: tap to flip, run along the rail, tap to come down; 8 seconds is right; never confusing | |
| 8 | Upside down with nothing overhead: up out of the top and back down, without upset | |
| 9 | The suit colours and names in the bar make each one clear | |
| 10 | Two players: each has their own; one shrunk or mega does not get in the other's way | |
| 11 | It still runs smoothly on the television | |

Checked before the gate (not a substitute for this run): each moving power-up's rules and the new pieces
(`movers.test.ts`: 23 tests, among them a tunnel only a shrunk astronaut gets through, a secret room found once,
growing only where there is room, gravity over landing on a rail's underside and coming back, out of the top and back);
World 1's levels still finishable, every power-up in a pod, and no secret room reachable at full size
(`levels.test.ts`); the art against the catalogue; in Playwright, by keyboard and by a fake remote with a Nunchuk, a
shrunk astronaut through Level 1's tunnel into its secret room, the rocket pack's blast, a comet dash, gravity over and
back, the moon boots' shockwave, and the mega suit grown and worn off, axe clean with a secret room found; the earlier
journeys still pass; screenshots at 1920×1080 looked over by Claude.

## The owner's answer

| When | Answer |
|---|---|
| | |
