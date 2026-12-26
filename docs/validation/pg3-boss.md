# PG3: Colony Run's first boss, Queen Bubbla, on prod

Part of the owner's test at the end (PD28, owner 2026-12-24: "will test all on prod at the end"), after the one family
release that carries PG4B, PG4C, PG3 and whatever follows. With Wii Remote mode on, choose **The boss: Queen Bubbla's
crater** on Colony Run's start screen ([scope §3.2](../plan/scope-platform-game.md#32-the-questions-woven-in)). Every
number (her speed, her hops, the bounces) is an assumption to tune.

## How the fight goes

1. You start on a ledge with a beacon. Bubbla cannot hop up there, so it is safe.
2. Bubbla walks along the floor in her bubble and hops now and then. Touching her is a bump, as an alien's is.
3. A **pink shield crystal** floats somewhere in the arena. Touch it for a question. When the question ends, right or
   not, her bubble gets weaker: full, fainter, thin, then **pop**. A right answer is a star. The next crystal shows two
   seconds later, somewhere else. Three questions in all.
4. With the bubble gone, **jump on her three times** (she flashes between jumps, and gets faster).
5. She shrinks away and the airlock opens: run to it.

With two players, the shield crystals take turns, player 1 first; the crystal's ring is in the colour of whoever's turn
it is.

![The arena: the start's ledge, the beacon, a pod and a shield crystal](pg3/arena.png)

![Queen Bubbla in her bubble](pg3/bubbla.png)

## What to try

| # | Try | Result |
|---|---|---|
| 1 | The arena is easy to understand: the bar says what to do ("3 questions to weaken the shield", then the jumps) | |
| 2 | Bubbla is fun, not scary; her speed and hops feel fair for a 5 to 7 year old | |
| 3 | The shield crystals are easy to reach; the bubble getting thinner is easy to see | |
| 4 | Jumping on her with the bubble up: the bounce and the message make clear what to do instead | |
| 5 | Three jumps once the bubble is gone feels right; the win feels like a big moment | |
| 6 | Two players: the turns at the shield crystals are clear | |
| 7 | With a remote: a jump on her buzzes | |

Checked before (not a substitute for this run): the boss's rules (`boss.test.ts`: 9 tests, among them walking and
turning without ever climbing the ledge, the bounce off the shield, her bump taking the helmet, the power-up and a
heart in turn, the star shield bouncing off, the crystals one at a time and in turn, two players taking turns, three
jumps a little apart beating her, the airlock shut until then); the arena's finishability with every shield crystal
reachable (`levels.test.ts`); the screen's count and stars (`ColonyRun.test.tsx`); in Playwright, by keyboard and by a
fake remote, the arena chosen, the three questions answered, the three jumps and the airlock, axe clean.

## The owner's answer

| When | Answer |
|---|---|
| | |
