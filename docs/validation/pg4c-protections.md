# PG4C: Colony Run's protections, on the television

The owner (and a second child, for two players) plays World 1 on the PC by the television and says whether the three
protections work and are fun ([scope §3.6](../plan/scope-platform-game.md#36-power-ups-pg4a-pg4b-pg4c)). This is the
last of the three power-up phases. Every number (how long, how far, how fast) is an assumption to tune here.

## Before playing

1. **The release comes after this gate** (PD27, owner 2026-12-24): PG4B and PG4C ship together in one family release,
   which the owner dispatches once this gate is approved. To try PG4C before then, play it from the development server
   on this PC: `cd web/player && npm run dev`, then open http://localhost:5173 in Chrome on the television.
2. Nothing to change in the admin.
3. Wii Remote mode on (Settings), as before; a second remote for two players.

## The three protections

They come from supply pods and right answers at star crystals, as the other power-ups do. A protection is held **on
top** of a blaster or moving power-up: the bar shows a chip for each. Picking up another protection replaces the one
held; picking up another power-up leaves the protection alone.

| Protection | Colour | What it does |
|---|---|---|
| **Star shield** | gold | For 8 seconds nothing hurts. Every alien you touch goes back to its portal, and you run a little faster. The suit flashes through colours with a glow. |
| **Bubble helmet** | light blue | A bubble round your head. It takes the next bump for you, so your power-up and hearts are safe, then pops. It lasts until then. |
| **Satellite buddy** | orange | A little drone circles you for 20 seconds. Once a second it zaps the nearest alien close to you (an orange beam). |

![The star shield: the suit in a new colour, with a glow](pg4c/star.png)

![The bubble helmet, held with the plasma blaster: both in the bar](pg4c/helmet.png)

![The satellite buddy zapping an alien](pg4c/buddy.png)

Where they are in World 1: Level 1's pods add the bubble helmet; Level 2's the star shield and the satellite buddy;
Level 3's all three. The pods look the same as the others: what is inside is a surprise.

## What to try

| # | Try | Result |
|---|---|---|
| 1 | The star shield: running into aliens is fun; 8 seconds is the right length; "The star shield wore off" is clear | |
| 2 | The star shield's colours: easy to see, not too flashy | |
| 3 | The bubble helmet: easy to see on the head; a bump pops it and the message is clear; the power-up stays | |
| 4 | The bubble helmet: after the pop, the next bump takes the power-up as usual (not a surprise) | |
| 5 | The satellite buddy: the drone is easy to see; the zaps reach far enough; 20 seconds is right | |
| 6 | The bar: a power-up and a protection side by side make sense | |
| 7 | Two players: each has their own protection | |
| 8 | With a remote: picking one up buzzes; the helmet popping buzzes | |
| 9 | It still runs smoothly on the television | |

Checked before the gate (not a substitute for this run): the protections' rules (`protections.test.ts`: 9 tests, among
them held on top of a power-up, the star sending aliens home with no bump and wearing off after 8 s, the helmet popping
before the power-up and the hearts, the buddy zapping within reach once a second and leaving an alien out of reach
alone, each astronaut's its own, and gone with the last heart); a right answer dropping all fifteen power-ups in turn;
World 1's levels still finishable with every power-up in a pod (`levels.test.ts`); the art against the catalogue; in
Playwright, by keyboard and by a fake remote with a Nunchuk, the star shield ramming aliens with no heart lost, the
helmet popping at a bump with the blaster and hearts kept (and the remote buzzing), and the buddy zapping, axe clean with
a protection held; the earlier journeys still pass; screenshots at 1920×1080 looked over by Claude.

## The owner's answer

| When | Answer |
|---|---|
| | |
