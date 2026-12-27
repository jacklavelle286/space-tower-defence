# PG6 and PG7: Colony Run's ice moon and Mars, on prod

Part of the owner's test at the end (PD28, PD29, owner 2026-12-27: "build worlds 2 and 3 now, test all at the end"),
after the one family release. With Wii Remote mode on, Colony Run's start screen now asks **Choose a world** before
**Choose a level** ([scope §3.2](../plan/scope-platform-game.md#32-the-questions-woven-in)). Every number (the grip on
ice, the icicles, the geysers, the bosses' speeds and charges) is an assumption to tune.

![The start screen: three worlds, then the world's three levels and its boss](pg6/start-screen.png)

## World 2: the ice moon

- **Slippery ice**: the shiny strips in the floor. The astronaut is slow to get going on them and slides on after you
  let go.
- **Icicles** hang under ice ledges. Walk under one and it shakes, then falls: it bumps you (as an alien does) unless
  you move away in time. It grows back a few seconds later.
- **Clank**, in "Clank's ice rink" (the floor is all ice): he does not hop. Every few seconds he **shakes, then charges**
  across the rink until he hits the wall; jump out of the way. Each question knocks his armour down a step: full,
  cracked, then off. Then three jumps on him.

![The ice moon: a level](pg6/ice-level.png)

![Icicles under a ledge](pg6/icicles.png)

![Clank in his ice rink](pg6/clank.png)

## World 3: Mars

- **Lava geysers**: the dark red domes in the ground. They take turns: quiet, a rumble, then an eruption that throws
  an astronaut standing on one high in the air (good for reaching a crystal). No level needs them.
- **The Great Glorp**, in "The Great Glorp's volcano": quicker than the others, he hops and charges. His armour goes
  first, then he is in a bubble (full, then thin); bare and pink, three jumps on him win.

![Mars: a level](pg6/mars-level.png)

![The Great Glorp in his volcano](pg6/glorp.png)

## What to try

| # | Try | Result |
|---|---|---|
| 1 | Choosing a world, then a level, is easy; "Next level" after a world's boss goes on to the next world | |
| 2 | The ice moon and Mars look different from the Moon and from each other, and the ground is easy to read | |
| 3 | Slippery ice is fun, not frustrating; a 5 to 7 year old can still stop on a ledge | |
| 4 | An icicle's shake gives time to get out of the way | |
| 5 | A geyser's rumble is easy to see before it erupts; being thrown up is fun | |
| 6 | Clank's shake before a charge is a clear warning; his charge can be jumped | |
| 7 | The Glorp feels like the hardest boss, but still fair | |
| 8 | Two players in each world and arena | |

Checked before (not a substitute for this run): the pieces' rules (`worlds.test.ts`: slippery ice sliding further,
an icicle shaken loose, falling, bumping a heart and growing back, left alone when no one passes, no bump through the
star shield; a geyser's turns and its throw, only over it; Clank never hopping and charging faster than he walks until a
wall; the Glorp hopping and charging; each boss's pictures for its shield; a level loading only its own world's art);
every level and arena finishable, each with 4 to 6 gates, a tunnel into a secret room and a ceiling rail, and each
world's pods holding every power-up (`levels.test.ts`); in Playwright, World 2 chosen by keyboard, an icicle falling
on the astronaut, the level finished and Clank beaten; World 3 chosen by a fake remote, a geyser throwing the astronaut,
and the Great Glorp beaten.
