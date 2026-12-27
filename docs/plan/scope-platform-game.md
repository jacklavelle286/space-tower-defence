# Scope: a one- or two-player platform game with the questions woven in (PG stage)

Status: decisions PD1–PD12 **[CONFIRMED by owner, 2026-12-11]** ("all as recommended, start PG0 after WR2"), with
PD12 changed: PG0 follows WR2's gate, before WR3. The design details stay **[PROPOSAL]** until each phase's gate;
ADR-0065 records the decisions in PG0. PD13–PD19 (new moves, hearts, level pieces, and two players before the boss)
**[CONFIRMED by owner, 2026-12-12]** after playing PG2 ("i want all the features - then we need to create this for
two astronauts at once"). PD20–PD25 (power-ups, after two players) asked for by the owner at PG2B's gate,
2026-12-13; at PG4's gate the owner took all fifteen offered (PD20), and PD26 proposes three phases for them, PG4A,
PG4B and PG4C; how each works is **[PROPOSAL]** until its phase starts. Written at the owner's ask, for the family edition only: "it would be good to have a 1/2 player platform style
game like mario with the same questions interweaved - this will need new backgrounds but can reuse the same aliens,
astronauts bossess etc - again only on this laptop - lets scope it out".

## 1. Goal

One child, or two side by side on the sofa, run and jump an astronaut through short side-scrolling levels on the
television. Aliens patrol the platforms, a closed gate across the path opens when the child answers a question, and
a boss waits at the end of each world. The questions are the ones the other games use, chosen for each child's school
year, and the signed-in child's answers count in My progress.

It is **an original game in the platform genre**. It has the colony's own astronauts, aliens and bosses, its own
worlds and its own level designs. No characters, items, level layouts, sounds or look are borrowed from any existing
platform game.

What the owner has said **[CONFIRMED by owner, 2026-12-11]**:

| Question | Answer |
|---|---|
| What | A platform game, one or two players, with the questions woven in |
| Playing | "i want to control and move the astronaut and have them jump up and down and stuff": the child steers the astronaut, runs and jumps (§3.1) |
| Art | New backgrounds; reuse the aliens, astronauts and bosses |
| Where | "only on this laptop": the family edition, on the PC by the television (read as PD1) |
| Wii extras (rumble, shake, lights) | "for now i would leave it" |

## 2. What exists and what is missing

From reading `family` on 2026-12-11 **[VERIFIED by reading the code and `docs/art/asset-catalogue.json`]**.

**Reused as it is:**
- **The games foundation (stage MG)**: the registry (`game-data/games/`, a new `gameId`), plays (R77 start, R79
  answers in batches and finish, the server judging again), decks from the bank, Make it for me, Home's game row, My
  progress per game, speech for plays (R15) and the SESSION lease. A platform play is a play like any other.
- **`LearningPanel`** shows and judges the question at a gate, as `ItemPanel` does in the other games.
- **Phaser 4.2.1**, already the battlefield's engine, draws the game, so no new engine or library is needed. It
  includes Arcade Physics **[VERIFIED `web/node_modules/phaser/src/physics/arcade`]**, but the movement is the game's
  own tile physics instead (PG0, 2026-12-11): plain functions in tiles and seconds (`web/player/src/games/colony-run/`),
  unit tested, the same rules the finishability test uses (§5), and the same at any frame rate.
- **Aliens** (`aliens` family): Blob, Mite, Shell, Guard, Patch and Slime walk in 6 frames, the Flutter flies, the
  slimelets hop, and the Guard has a pop. They become the platform enemies. **[VERIFIED in PG1, 2026-12-12]** their walks
  are drawn three-quarter on, facing right, as the astronauts are, and read as side-on on a ground line beside the
  astronauts' platform frames ([validation/pg1-art.md](../validation/pg1-art.md)), so none needs a new walk.
- **Bosses** (`bosses` family): Wobble, Clank (full, cracked, plates off), Bubbla (bubble full, thin, none), the
  Mothership and Glorp, each walking in 6 frames at 384×384. Their damage states suit a boss fight driven by right
  answers.
- **The Wii Remote layer (stage WR)**: connecting, sleep and wake, the highlight and pointing for the question panel.
- **Sound**: the existing cues and recipes (`web/player/src/sound/`).

**Missing:**
1. **The astronauts cannot run or jump.** They have idle and attack (or emit or pulse) frames only, drawn for a tower
   on a pad. A platform hero needs side-on **idle, run (6 frames), jump, fall and a bump** (knocked back, not hurt).
2. **Side-on worlds.** The battlefield backdrops are top-down. Each world needs parallax layers (far sky, middle
   hills, near ground), a tile set (ground, platform, edges), and props: the question gate, a beacon (checkpoint),
   collectable stars or crystals, and the level's end.
3. **A level format and levels.** Nothing describes a side-on level.
4. **A second player.** WD5 settled one remote at a time; two players need two remotes, or a remote and the keyboard,
   read at once and told apart.
5. **Guest questions.** One profile belongs to one sign-in (`U#<sub>`, `PROFILE`) **[VERIFIED
   `api/shared/profile.py`]**, so a second child on the same screen is not signed in. Their questions, for their own
   school year, have to come from somewhere (PD6).

## 3. How it plays

### 3.1 Moving

- **Left, right, jump.** That is the whole move set. There is no running button and no attack button: an alien is
  dealt with by jumping on it, which sends it whooshing back to its portal (the alien never dies).
- **Kind to small hands** **[CONFIRMED at PG0's gate, 2026-12-12: the first numbers kept, "felt great"]**:
  - a short grace period to jump just after running off an edge;
  - a jump pressed just before landing still counts;
  - holding jump goes a little higher, a tap goes low;
  - no jump needs pixel-perfect timing.
- **No fail state** (as D4 in the games scope). There are no lives and no timer.
  - Touching an alien bumps the astronaut back and makes them flash for a moment. It costs nothing.
  - Falling into a crater floats the astronaut back up to the last beacon.
  - A level always ends; the stars collected are the score.
  - **[CHANGED by owner, 2026-12-12, PD14]** From PG2A an alien's touch costs a heart (§3.5). With none left the
    astronaut goes back to the last beacon with full hearts, keeping its stars and open gates. A level still always
    ends, and there is still no timer.

### 3.2 The questions, woven in

- **Gates.** A shimmering force field closes the path, about every 30 to 45 seconds of play, so a level of 3 to 4
  minutes asks **4 to 6 questions** **[PROPOSAL]**. Walking into it pauses the game and opens the question panel
  over the level. A right answer opens the gate with a cheer. A wrong one gets the panel's usual help and another go,
  as in the other games **[ASSUMPTION: the same tries and help as `ItemPanel`]**.
- **Star crystals.** Some floating crystals, off the main path, ask a bonus question for extra stars. They are
  optional: a child who does not want one jumps past.
- **The boss.** Each world ends with a boss fight. The boss walks and bounces about the arena behind a shield, and
  each right answer weakens the shield, using the boss's own states: Bubbla's bubble goes full, then thin, then
  none; Clank goes full, then cracked, then plates off. With the shield down, three jumps on the boss win. About 3
  questions per boss **[PROPOSAL]**.
- **[PG3 as built; PROPOSAL, tried by the owner on prod at the end (PD28)]** World 1's boss is **Queen Bubbla**, in
  her own arena after the three levels (a fourth choice on the start screen: "The boss: Queen Bubbla's crater"):
  - **The arena**: one screen and a half wide, walled. The astronaut starts on a ledge with a beacon, two tiles high, which
    her hop (1.2 tiles) cannot reach, so the start is safe. Two walkways, two oxygen bubbles and a pod (the bubble helmet).
  - **Bubbla** walks to and fro on the floor (1.6 tiles a second), turning at the walls, and hops every 2.6 s, waving her
    wand; she gets faster, and hops more often, with each jump on her. Touching her bumps, as an alien does (the
    bubble helmet, then the power-up, then a heart); the star shield and the mega suit bounce off her.
  - **Shield crystals** (the star crystal, pink): one floats at a time, in three places in turn. Touched, it asks a
    question; when the question ends, **whatever the answer** (as a gate, PD10), her bubble weakens: full, thinner,
    thin, then popped. The next crystal shows 2 s later. A right answer is a star, as at a gate. With two players the
    crystals take turns (player 1's first), the ring in the player's colour. Jumping on her with the bubble up bounces
    off it ("Her bubble is too strong. Touch a shield crystal…", said once).
  - **With the bubble popped**, three jumps on her win (each 1.2 s apart: she flashes); the astronaut bounces high off her.
    Beaten, she shrinks away and the airlock opens. The bar counts the questions, then the jumps.
  - **Not built** [CHANGED]: the arena edge prop (§4, the walls are the Moon's rock instead); blasters, spins and zaps
    do not hurt her (only jumps do, "three jumps on the boss win").
  - **The numbers** [ASSUMPTION: to tune on the TV]: her speed, hop height and timing, the bounces, the 2 s gap.
- **[PG6 and PG7 as built; PROPOSAL, tried by the owner on prod at the end (PD28, PD29)]** Worlds 2 and 3, the places
  and bosses the owner chose (PD30, PD31). The start screen asks "Choose a world" (World 1: the Moon, World 2: the ice
  moon, World 3: Mars), then that world's three levels and its boss's arena. After a world's arena, **Next level** goes
  on to the next world's first level. Each level's file says its world; the saved choice is still one number.
  - **World 2, the ice moon** (`levels/ice-{1,2,3,boss}.json`): its own sky (a ringed planet), snowy peaks, ice
    spikes, and ice-blue ground, crumbly floor, cracked rock and tunnel (`tools/art/worlds.py`, which draws the Moon's
    ground in the world's colours; the colony's metal walkways, rails and pods are the same in every world). Two new
    pieces:
    - **Slippery ice** (`i`): solid like ground, but the astronaut gets going and stops at about a fifth of the usual
      rate, so it slides on past where it let go.
    - **Icicles** (`y`), hanging under a ledge: an astronaut passing beneath (within a tile each side, 7 rows below)
      shakes one loose; it shakes for 0.5 s, falls, and bumps whoever it lands on (as an alien: the helmet, then the
      power-up, then a heart; not the star shield or the mega suit), then smashes and grows back 4 s later.
    - **Clank** guards the ice moon, in "Clank's ice rink" (as Queen Bubbla's crater, with a slippery floor). He is
      bigger (2.8 tiles wide) and slower (1.2 tiles a second), and **does not hop**: every 3.6 s he shakes (0.7 s, "he's
      going to charge!", said once) and charges across at 4.5 tiles a second until a wall stops him. His shield is his
      armour: full, then cracked, then off, his plates falling at each question.
  - **World 3, Mars** (`levels/mars-{1,2,3,boss}.json`): a sky with a small sun and two moons, red mesas, rocks, and
    red ground. One new piece:
    - **Lava geysers** (`g`), standing on the ground: quiet for 2.4 s, a rumble for 0.6 s, then an eruption for 0.8 s
      that throws an astronaut on or just over it 6 tiles up; each geyser goes 1.3 s after the one before. They can
      reach a crystal, but every level can be finished without them.
    - **The Great Glorp** guards Mars, in "The Great Glorp's volcano": quicker (1.8 tiles a second), hops higher (1.5
      tiles; the start's ledge is still 2 high), and charges too (every 4.8 s, at 4). His shield is his armour, then
      his bubble (full, then thin), then he is bare and pink, as when he charges.
  - **Each world's pods** hold every power-up across its levels (the arena's pod, the bubble helmet).
  - **The bosses' words** are their own ("Got him!", "Clank's armour is off", "The Great Glorp's bubble is gone").
  - **The loading words** are "Getting the world ready…" (they said the Moon).
  - **Not built** [CHANGED]: no new aliens or props per world (the same aliens, gates, beacons and airlock everywhere);
    no world-specific music. The shrink ray's "low gravity's haze" question (PG4B) is still open.
  - **The numbers** [ASSUMPTION: to tune on the TV]: the grip on ice, the icicles' and geysers' timings and heights,
    Clank's and the Glorp's speeds and charges.
- **Which questions.** A deck from the registry, as in the other games, with any type the panel draws **except
  typed answers** (`TY`): this game is played from the sofa with remotes, and typing needs a keyboard (WR1 §4.1). That
  leaves multiple choice, picture select, number select, arrange and punctuate (`MC`, `PS`, `NS`, `AR`, `PU`; `OM`
  if the panel draws it) **[VERIFIED the type codes in `contracts/topics.json`]**.
- **Read aloud.** The question's speech clip plays as it opens, as in the other games (R15's play form).
- **As built in PG2** **[PROPOSAL until the PG2 gate]**:
  - **The stars are the right answers**, at gates and crystals alike: the server's count of right answers in the
    play, kept as the game's best (no new field). A crystal is one more chance at a star.
  - **A gate opens whatever the answer.** A wrong answer gets the panel's usual tries and help (`ItemPanel`); when the
    tries are used up the panel shows the answer, and Continue opens the gate (no fail state, PD10). A gate is 4 tiles
    tall and solid until its question ends, so it cannot be jumped.
  - **A play draws 12 questions** (World 1's levels have 4 to 6 gates and 2 crystals). If the deck runs out, a gate
    or crystal opens by itself.
  - **Falls** return the astronaut to the last beacon passed, or to the start.
  - **Home's card** shows only where Wii Remote mode is on (PD1); the keyboard works there too.

### 3.3 Two players

- **One shared screen.** Both astronauts are on the same level at once. The camera follows the point between them
  and zooms out a little when they spread apart. A child left behind at the screen's edge is carried along, and one
  who falls floats back beside the other.
- **Taking turns at gates.** Each gate is marked with one player's colour and alternates between them. The panel
  says whose turn it is ("Pip's question") and shows that child's questions, for their school year. A boss's
  questions alternate the same way.
- **Joining and leaving.** Player 2 joins at any time by pressing a button on a second controller, and leaves from
  the pause menu. Player 1's game carries on alone.
- **Whose record** (PD6): player 1 is the signed-in child, and their answers count. Player 2 plays as a **guest
  with a school year** chosen when they join, and their answers are not recorded.

**[PG4 as built; approved at PG4's gate, 2026-12-13]**
- **Joining is on the start screen** [CHANGED from "joins at any time"]: the start screen now comes before the play
  starts and asks how many play, player 2's astronaut (any but player 1's) and player 2's school year, because the
  guest's questions are drawn when the play starts (R77 `guest`, §6, no new route). Within that level player 2 can
  leave from the pause and come back by pressing on their controller (or **Player 2 joins** in the pause). A level
  started for one player stays one player's.
- **Controllers**: player 1 is the first remote and the arrow keys; player 2 a second remote, opened from the
  DolphinBar's other slots only while two play and lit as player 2 (PD4: WD5 changed for this game only), or the
  keyboard's W A S D (Q sprints, E spins). The second remote never works the page except at player 2's own question,
  when the first does not (`RemoteService.setDriver`); its pointing pulls in crystals for player 2.
- **Gates** alternate, the first player 1's (the gate's index even: player 1); with player 2 gone, every gate is player
  1's. A closed gate shows the number of whoever's turn it is in their colour (amber 1, pink 2); the panel says
  "Pip's question" and is ringed in that colour. A **crystal** is asked of whoever reached it or pulled it in.
- **Each their own**: hearts, moves, combos, the crystal pulled in, a heart back for a right answer; each remote
  rumbles for its own astronaut. Whoever reaches the airlock ends the level.
- **Staying together** [ASSUMPTION: to tune on the TV]: the camera frames both, zooming out from 11 tiles tall up to
  15 as they spread (`camera.ts`). One who falls, or runs out of hearts, comes back beside the other where the other
  last stood (alone: the last beacon, as before). One more than 18 tiles behind the other floats up beside it
  (`SPREAD`), so both always fit on the screen.
- **The score**: player 1's stars are the server's count, as before; player 2's right answers are counted in the
  browser, shown in the bar and on the finish, and kept nowhere.

### 3.4 Controls

**[PROPOSAL; settled with the remote in hand in PG0, as WD7 was]**

| Control | Remote held sideways (no Nunchuk) | Remote and Nunchuk | Keyboard, player 1 | Keyboard, player 2 |
|---|---|---|---|---|
| Move | + pad left and right | Stick | ← → | A D |
| Jump | **2** (hold for higher) | **A** | Space or ↑ | W |
| Sprint (PG2A) | hold **1** | hold **C** | hold Shift | |
| Double jump (PG2A) | **2** again in the air | **A** again in the air | Space or ↑ again | W again |
| Spin (PG2A) | shake the remote | shake the remote or the Nunchuk | X | |
| Zoom down (PG2A) | the + pad's down (as held sideways), in the air | **Z** in the air | ↓ in the air | S in the air |
| Grab a crystal (PG2B) | point and **B** | point and **B** | | |
| Sprint, spin (PG4: player 2's keys) | | | | hold **Q**; **E** |
| Pause | **+** | **+** | Esc or P | |
| Question panel | + pad and **2** move and press, or point and A | The stick and A, or point and A | As in the other games | |

- **The question panel** answers to the controller of the player whose turn it is, so the other child cannot answer
  for them.
- **The sideways hold** is the natural way to hold a remote without a Nunchuk for a side-on game, and it needs only
  the + pad and the 1 and 2 buttons. It is a separate button map from WR1's, used only inside this game.

### 3.5 More moves, hearts and level pieces (PG2A, PG2B)

Asked for by the owner after playing PG2 (2026-12-12): "sprint by holding c and moving, double jump by tapping a,
shake remote to spin and attack aliens, health bar which goes down when attacked and you have to restart, some aliens
have more health and when you jump up and press Z you zoom down quick", then all eight of Claude's further ideas.
The numbers are **[ASSUMPTION]**s to tune on the television, as PG0's were.

**PG2A: moves and hearts**
- **Sprint**: held, the top speed is 1.6 times the run. A running jump goes further, not higher.
- **Double jump**: a second press of jump in the air jumps again, up to 2 tiles, once until the astronaut lands. The
  first jump's grace period still comes first, so a late press off an edge is a first jump.
- **Spin**: shaking the remote (or the Nunchuk) spins the astronaut for 0.4 s. An alien within about a tile is hit
  and nothing bumps the astronaut while it spins. Then a short rest (0.6 s) before the next spin.
- **Zoom down** (a ground pound): in the air, the astronaut stops for a moment and drops fast, straight down.
  Landing on an alien this way hits it twice.
- **Hearts**: 3 for every child (owner: "3 hearts across all time"). A bump from an alien costs one, then a moment
  when nothing can hurt (the flash, as now). With none left, a short pause and back to the last beacon (or the start)
  with 3 hearts; the stars and open gates are kept (owner: "back to last beacons"). A fall into a crater costs no
  heart (it already sends you back). **Every right answer gives a heart back**, up to 3.
- **Tougher aliens**: some take 2 or 3 hits, shown as pips above them. A jump on top or a spin is 1 hit, a zoom down
  2. A hit that leaves it standing makes it flash; the last sends it whooshing back to its portal, as now, and it
  comes back whole.
- **Gates reach the top of the level**: a closed gate is a force field from the ground to the sky, so a sprint and a
  double jump cannot get over it.
- **Rumble**: the remote buzzes when the astronaut is hit (longer when the hearts run out), lightly on a jump onto an
  alien, and when a gate opens.

**PG2B: level pieces**
- **Bounce pads**: a Moon spring that throws the astronaut high.
- **Low gravity**: marked patches where the astronaut floats (gravity at a third).
- **Crumbly floors and cracked rocks**: a zoom down breaks them, sometimes into a hidden place with a crystal.
- **Moving and falling platforms**: walkways that slide to and fro, and ones that drop a moment after you land.
- **Stomp combos**: three aliens jumped on without touching the ground gives a heart back. **[PROPOSAL]** a heart
  rather than a star: the stars are the server's count of right answers (§3.2, as built in PG2), and a star that is
  not an answer would need a new field.
- **Oxygen bubbles**: floating bubbles; touching one gives a heart back.
- **Point to grab**: pointing the remote at a crystal out of reach and pressing B pulls it in with a tractor beam.
  Every crystal can still be reached by moving (the finishability test), so the keyboard misses nothing.

**[PG2B as built]** The numbers, all **[ASSUMPTION]**s to tune on the television: a bounce pad throws 6.5 tiles; low
gravity is a third, and the fastest fall there 0.45 of the usual; a moving walkway slides at 2 tiles a second; a
falling one drops 0.6 s after it is landed on and is back 3 s after it has fallen out of the level; a popped bubble is
back after 15 s; a crystal is pulled in from up to 8 tiles (middle to middle) in 0.45 s, and a click on it does the
same as pointing and B. A zoom down breaks the whole run of crumbly floor it lands on and drops on through. A popped
bubble or a combo with every heart full gives nothing more. A crystal pulled in waits at the astronaut while its
question is open. World 1's levels: Level 1 has a bounce pad (with a bubble above it), a hidden room under crumbly
floor with a third crystal, a crater crossed by a moving walkway, a cracked rock and a bubble after the tough alien;
Level 2 a bounce pad under the first walkways, a low-gravity patch over a crater, falling walkways across a crater,
three aliens in a row for a combo with a bubble above, and a rock on the hill; Level 3 a hidden room and third
crystal, a bounce pad up to the ridge, a wall of two rocks, a moving and a falling walkway in craters, two bubbles and
low gravity at the finish.

Every level stays finishable with the plain run and jump alone; the new moves make it quicker and more fun, never
required.

### 3.6 Power-ups (PG4A, PG4B, PG4C)

Asked for by the owner at PG2B's gate (2026-12-13): "a series of powerups - just like how they work in mario (i.e.
they get a powerup and either shoot fireballs / ice etc but they all need to be space themed". At PG4's gate the owner
took every one of the fifteen offered (2026-12-13: "i love it all ... i want all the powerups", PD20). Original
power-ups in the genre's way of working, drawn in this game's own style. Three phases, each with its own gate (PD26):
**PG4A** the pods, the rules and the six blasters; **PG4B** the six movement power-ups and the level pieces they need;
**PG4C** the three protections. Each phase's details are a **[PROPOSAL]** until it starts, and the numbers are
**[ASSUMPTION]**s to tune on the television.

**How power-ups work** (PG4A, for all three phases):
- **Supply pods** (PD21): a metal crate with a glowing panel, a new level character `P`, solid like ground. Bumped from
  below with the head, or hit by a zoom down from above, it pops out a power-up capsule and goes dark (still solid).
  Which power-up each pod holds is the level file's `pods` list, the pods taken left to right (the list repeats if it
  is shorter).
- **One held at a time** (PD20): a new blaster or movement power-up replaces the old. PG4C's protections are held on top
  of it.
- **Getting hit** (PD22): with a power-up, a bump takes the power-up instead of a heart (then the usual flash). Kept
  through a fall into a crater; lost when the hearts run out; every level starts without one.
- **Answers give power-ups** (PD23): a right answer at a crystal also drops a capsule beside the astronaut, taking in
  turn the power-ups built so far, so the bonus questions are worth more.
- **Fire** (PD24): a tap of the sprint button (**1** sideways, **C** with a Nunchuk, Shift on the keyboard, Q for player
  2); holding it still sprints, as in the genre's classics.
- **The suit** (PD24): tinted in the power-up's colour in the game, not redrawn for all six astronauts; the bar names
  the power-up each astronaut holds (and a screen reader hears it when one is taken or lost).
- **Two players** (PD25): each astronaut holds their own; whoever touches a capsule first gets it. Nothing an
  astronaut fires hurts the other.
- **No level needs one**: every level stays finishable with the plain run and jump (the finishability test treats a pod
  as ground), and the power-ups make it quicker and more fun.

**PG4A: the blasters.** Each fires on a tap of the sprint button.
- **Plasma blaster** (orange; as a fire flower): a plasma ball that bounces along the ground. An alien it touches takes
  one hit; it breaks a cracked rock. At most two of an astronaut's balls out at once; each lasts 1.6 s, or until it
  meets a wall.
- **Frost blaster** (icy blue; as an ice flower): a frost ball that bounces lower. The alien it touches freezes into a
  block of ice for 5 s: it stops, does not bump, and can be stood on as a step. A zoom down on it shatters it and sends
  the alien back to its portal, however many hits it had left. Two out at once.
- **Bubble blaster** (aqua): a slow bubble that drifts ahead and rises. The alien it touches is caught in it and floats
  up and away, back to its portal, over 3 s; jumping on a caught alien's bubble pops it with a big bounce. Two out at
  once.
- **Orbit disc** (green; as a boomerang): a ring thrown ahead that flies 5 tiles and comes back to the thrower, through
  aliens, a hit each way; a wall turns it back early. One out at a time.
- **Comet lobber** (gold; as a hammer): a comet thrown up and ahead in an arc, over walls. Every alien it passes takes
  two hits (as a zoom down); where it lands it breaks crumbly floor or a cracked rock. One out at a time.
- **Tractor beam** (violet; this game's own, for the remote): point at an alien with the remote and press **B** (or
  click it) to lift it in a beam up over the astronaut's head; a tap of fire throws it ahead, hitting every alien in its
  way, and it goes back to its portal. Without pointing (the keyboard, or a remote not pointing at anything), a tap of
  fire lifts the nearest alien ahead within 6 tiles. B on a crystal still pulls the crystal in.

**[PG4A as built; CONFIRMED by owner 2026-12-24 at PG4A's gate]**
- **The capsule slides off** [CHANGED from "floats just above it until touched"]: bumped from below, it pops up, slides
  off the pod the way the astronaut faces and comes to rest on the ground just ahead, so a child runs into it rather
  than having to climb onto the pod. Zoomed onto, it is taken at once (the astronaut is standing on the pod).
- **World 1's pods**: four in Level 1 (plasma, frost, bubble, tractor), four in Level 2 (orbit, comet, plasma, frost),
  five in Level 3 (tractor, bubble, comet, orbit, frost), each two tiles above open ground with a gap to jump into.
- **The tractor beam's pointing**: B on a crystal pulls the crystal in as before; B on an alien lifts it (within 8
  tiles, as for crystals), and the alien pointed at gets a violet ring. A thrown alien flies at the astronaut's middle,
  so it meets the aliens walking there.
- **The suit's tint** is the power-up's colour taken 40% towards white, so the face and outline still read.
- **The numbers** [ASSUMPTION: to tune on the TV]: plasma 9 tiles a second, bouncing 0.45 tiles; frost 8, a 5 s freeze;
  bubble 4 and rising, 3 s to float away; orbit disc 5 tiles out at 10, back at 12; comet 6 across and 10 up; a thrown
  alien 12; the tractor beam reaches 6 tiles ahead and 3 up or down; a capsule slides at 2.2.

**PG4B: moving power-ups** [CONFIRMED by owner 2026-12-24: "start PG4B now"; changes as built are marked below]:
- **Rocket pack** (as a propeller): a shake of the remote (or X) blasts the astronaut 5 tiles straight up, spinning, so
  aliens on the way are hit; then holding jump floats down slowly. Once until landing.
- **Moon boots**: jumps half as high again; landing from a jump sends a shockwave along the ground that flips every
  alien within 2 tiles (one hit).
- **Comet dash**: a tap of fire dashes 4 tiles ahead, fast, through aliens (a hit each) and cracked rocks; once a
  second.
- **Shrink ray** (as a mini mushroom): half the size; fits through tunnels one tile tall (a new level piece) to secret
  rooms, and runs on low gravity's haze. A bump makes the astronaut its own size again.
- **Mega suit** (as a mega mushroom): three times the size for 10 s, walking through aliens and rocks; then back to
  its own size, with no power-up.
- **Gravity boots**: a tap of fire turns gravity over, to run along a ceiling (a new level piece over some stretches),
  for up to 8 s or until tapped again.
- World 1's levels gain the tunnels, secret rooms and ceilings these need, each still finishable without them.

**[PG4B as built; CONFIRMED by owner 2026-12-24 at PG4B's gate]**
- **The rocket pack**: as above. A jump pressed straight after the blast does not cut it short, and there is no double
  jump until the astronaut lands (the blast is the jump). A shake in the air after the blast is an ordinary spin.
- **The moon boots**: as above (the double jump is half as high again too). The shockwave reaches aliens within 2 tiles
  of the astronaut's middle that stand on the same ground (within 0.6 of a tile of its feet): one hit each, so a tough
  alien flashes and stays. Walking off a ledge is no shockwave; only a landing from a jump is.
- **The comet dash**: about 4 tiles in a quarter of a second, straight ahead with no fall, through aliens (one hit each,
  once a dash, and no bump) and cracked rocks; a wall stops it. Once a second.
- **The shrink ray**: half the size, the feet where they were; it falls a little slower (0.6 of the fastest fall).
  [CHANGED: "runs on low gravity's haze" is not built: what it should do was not clear. The owner can say at the gate.]
  A bump takes it, and the astronaut is its own size again once there is room (in a tunnel it stays small until it is
  out).
- **The mega suit**: three times the size, growing only where there is room (its 10 seconds start once grown). Every
  alien it touches goes back to its portal and cracked rocks it touches break; crumbly floor does not, so it never drops
  through the ground. Then it is gone, and the screen says "The mega suit wore off."
- **The gravity boots**: as above. Upside down, the astronaut stands on the underside of anything solid (a rail, an
  overhang, a pod); walkways that are jumped up through do not hold it, it cannot zoom down or jump on an alien, and
  bounce pads do nothing. With nothing overhead it goes out of the top of the level, comes back the right way up and
  falls back in. A bump (losing the boots) or 8 seconds turns it back.
- **The level pieces** [CHANGED: each World 1 level is 12 columns wider, to make room]: a **tunnel** (`t`), rock with a
  low burrow that only a shrunk astronaut fits (solid to aliens and shots); a **secret room** (`:`), drawn as rock until
  an astronaut first steps into it ("A secret room!"); a **ceiling rail** (`T`), a girder under the sky. Each level has
  a small hill with a tunnel in its foot into a secret room with an oxygen bubble (no pod inside, so nobody can grow in
  a room and be stuck), and a 12-tile rail with two oxygen bubbles under it. The finishability test checks no room can
  be reached without the shrink ray.
- **World 1's pods** now hold every power-up: Level 1 adds the shrink ray, gravity boots and rocket pack (7 pods);
  Level 2 the moon boots, shrink ray, comet dash, gravity boots and mega suit (9); Level 3 the rocket pack, comet dash,
  shrink ray, gravity boots, moon boots and mega suit (11). A right answer at a crystal drops all twelve in turn, the
  blasters first.
- **The art**: the six capsules, the rocket pack (two frames, its flames flicker) and the moon boots worn, the tunnel and
  the rail tiles. The scene draws the dash's streaks and the shockwave's ring, shows the astronaut at its size and upside
  down, and covers a secret room with the ground's own tile.
- **The numbers** [ASSUMPTION: to tune on the TV]: the rocket 5 tiles, its float 2.2 tiles a second; the boots 1.5 times
  the jump, the shockwave 2 tiles; the dash 16 tiles a second for 0.25 s, resting 1 s; the shrink half size; the mega
  suit 3 times for 10 s; gravity over 8 s at most.

**PG4C: protections** [CONFIRMED by owner 2026-12-24: "start PG4C now"; changes as built are marked below], held on top of a blaster or movement power-up:
- **Star shield** (as a super star): 8 s in which nothing hurts, every alien touched goes back to its portal, and the
  run is a little faster; the suit cycles through colours. Then it is gone.
- **Bubble helmet**: takes one hit before the power-up and the hearts do, then pops.
- **Satellite buddy**: a little drone that circles the astronaut for 20 s and zaps any alien within 2 tiles (one hit,
  once a second).

**[PG4C as built; PROPOSAL until PG4C's gate]**
- **Held on top**: one protection at a time, beside the blaster or movement power-up. A new protection replaces the
  last; a new power-up leaves the protection alone. The bar shows a chip for each, and a screen reader hears "Holding
  the plasma blaster and the bubble helmet". With no hearts left, the protection goes too. In two-player play each
  astronaut has its own.
- **The star shield**: as above, the run 1.2 times as fast. Aliens are sent home as the mega suit sends them (no
  stomp, no bump). The suit cycles through four colours with a soft glow (one colour with reduced motion).
- **The bubble helmet**: lasts until bumped. The bump still knocks the astronaut back and makes it flash, as any bump
  does, but takes nothing else: "Pop! The bubble helmet took the bump. Your hearts are safe." An alien still there
  when the flashing stops bumps again, and that one takes the power-up.
- **The satellite buddy**: 20 s. Once a second it zaps the nearest alien whose middle is within 2.5 tiles of the
  astronaut's middle [CHANGED from "within 2 tiles", ASSUMPTION: 2.5 tiles middle to middle leaves about 1.75 tiles
  between them, so the zap comes before the alien is close enough to bump; to tune on the TV]. An orange beam and a
  burst show each zap.
- **Pods**: Level 1 adds the bubble helmet (8 pods); Level 2 the star shield and satellite buddy (11); Level 3 all
  three (14). A right answer at a crystal drops all fifteen in turn: the blasters, the moving ones, then the
  protections.
- **The art**: the three capsules and the drone (two frames, its antenna light blinks). The scene draws the glow, the
  helmet's bubble, the drone circling and its zap.
- **The numbers** [ASSUMPTION: to tune on the TV]: the star 8 s and 1.2 times the run; the buddy 20 s, 2.5 tiles, once
  a second.

**The art** (PD24): PG4A the pod (full and empty) and its pop, the six capsules, the plasma ball, frost ball, bubble,
orbit disc and comet and their pops, the ice block and the bubble round a caught alien; the tractor beam is drawn by
the scene, as the crystal's is. PG4B and PG4C draw theirs (the rocket pack, the boots, the drone, the star shield's
glow, the new level pieces). Made by `tools/art/power_ups.py` in the house style.

## 4. The art

All drawn by hand in SVG in the style of [art/STYLE.md](../../art/STYLE.md), added to the catalogue and rendered by
`tools/art/render.py`, as the battlefield's art is. The owner reviews each batch in the gallery
(`docs/art/gallery.html`).

| What | How many | Notes |
|---|---|---|
| Astronauts, side-on | All six (PD5, changed 2026-12-12): run 6, jump 1, fall 1, bump 1 frames each, 128×128 (Sol 128×192); 54 frames. **[PG1]** The idle is the battle idle itself (4 frames), and the platform frames are made from its frame 01, so each astronaut looks the same in both games | The suit level 1 look only; suit levels 2 and 3 in a later phase if the children want them |
| World backgrounds | 3 parallax layers per world, each repeating across one screen's width (1920 wide; the sky 1056 tall, the hills 560, the near layer 360) | 3 worlds proposed (PD8). World 1 is the Moon, matching the colony's Luna; Worlds 2 and 3 are new places the owner chooses |
| Tile set | 1 per world: ground top, ground fill, floating platform, edges, crater edge | 64×64 tiles. **[PG1]** World 1 has 11: the ground's top and inside (two variants of each, mixed so no grid shows), its left and right ends and walls, and a floating walkway's two ends and middle (the colony's metal, so it is told from the ground) |
| Props | Gate (closed, opening, open), beacon (off, on), star crystal (and its sparkle), level end (the colony's airlock), boss arena edge. **[PG1]** The gate is four tiles tall (64×256), higher than a jump; the arena edge comes with the boss in PG3 | Shared across worlds, recoloured per world if needed |
| Aliens and bosses | Reused | A side-on walk only where the check in §2 finds one missing |

**Where the art lives.** The games scope's rule B-6.1 says "assets by category, never tied to one game", and the
other games draw library pictures (kinds) chosen in the admin. This game's art is animated frames and tile sets
packed into atlases, as the battlefield's is, so it lives in the catalogue, not the picture library
(PD7). The aliens and bosses are already shared with the battlefield, which keeps to the rule's spirit.

## 5. Levels

- **Made in the repo, not the admin, for now** (PD9). Each level is a small JSON file in
  `web/player/src/games/colony-run/levels/`: a grid of tiles, where the aliens patrol, the gates, crystals, beacons
  and the end. A level is drawn as rows of characters (a picture in text) so it reads easily in review.
- **Checked by a test.** Every level must be finishable with the real jump: a unit test walks the grid with the
  jump's real reach and fails if the end, a gate or a beacon cannot be reached, if a gate can be skipped, or if a
  crater has no beacon before it.
  **[PG2]** The test (`reach.ts`) runs the real movement code, standing and running jumps, tapped or held, from every
  place the astronaut can stand, one gate at a time. "A beacon before it" means within 16 columns before the crater
  (`BEACON_BEFORE_CRATER`). The characters are `#` ground, `-` walkway (jumped up through), `.` space, `S` start,
  `a` alien, `E` the airlock, `G` a gate (its foot), `*` a crystal and `B` a beacon. **[PG2A]** `2` and `3` are
  tougher aliens. **[PG2B]** `^` a bounce pad, `~` low gravity (an open cell between two `~` in its row is low
  gravity too), `%` crumbly floor, `o` a cracked rock, `=` a moving walkway (a run of them is one; it slides along its
  row until ground, the level's edge, a gate's column or a `|`), `v` a falling walkway and `O` an oxygen bubble. The
  test counts a moving walkway as a walkway all along its track and a falling one as a walkway; crumbly floor and
  rock are solid, so a level never needs them broken. It checks the level again with all of them broken: still
  finishable, every hidden place with a way out, and a crystal may be hidden there.
- **How many**: World 1 has 3 levels and a boss; Worlds 2 and 3 the same (PD8), so 12 levels in all.
- **A level designer** in the admin, as the battlefield's (stage LD), is a later idea, not in this stage.

## 6. Data, API and infrastructure

- **Registry**: a new `gameId`, `colony-run` (the name is PD2), in `games.schema.json`, `contracts/limits.json`'s
  `gameIds`, `api/shared/games.py` (`ASSET_KINDS`: none from the library; `GAME_SUBJECTS`: any subject) and the admin's
  Games page, with options such as questions per level, inside new limits.
- **Plays**: a play is one level. R77 starts it with the level's number of questions plus a few spare (for crystals
  and the boss), and R79 sends the answers in batches and finishes with the stars as the score.
- **Guest questions** (PD6): R77 gains an optional `guest: {schoolYear}`. The server then also draws the guest's
  questions for that year and stores them on the PLAY item marked as the guest's. They are judged in the browser
  only and **never counted** in `SUM#`, GAME or anything else. No guest name or other detail is asked for or stored.
- **No new route, table, bucket or infrastructure.** `play-start.schema.json` gains the optional field, and the API
  tests cover it.
  **[PG4 as built]** `guest: {schoolYear}` (0 to 5; nothing else allowed), Colony Run only (another game is 400
  `guest` `not-allowed`). The guest's questions are drawn from the deck's topics for their year's band with a seed of
  their own, as many as the child's, and kept on the PLAY item as `guest: {schoolYear, items}` with itemIds `g-01` …;
  fewer (even none) is fine, as a gate with no question left opens by itself. R77 and R78 send them as `play.guest`.
  R79's schema takes only `i-NN`, so a guest answer is refused whole and nothing of the guest reaches `SUM#`, GAME or
  My progress.
- **Saving part-way**: none. A level is a few minutes, and leaving it ends the play (its answered questions still
  count, as in the other games).

## 7. Decisions (PD1–PD12 all as recommended: owner in chat, 2026-12-11; PD13–PD19 the owner's asks, 2026-12-12; PD20–PD26 the owner's asks, 2026-12-13, details proposed)

| # | Decision | Recommendation |
|---|---|---|
| PD1 | **Where it shows.** "Only on this laptop" read as: the family edition only, and the game's card appears on Home only on a computer where **Wii Remote mode is on** (this PC). The keyboard still works there | **Yes**: it keeps the game where it is meant to be played, and no touch controls are needed. The other way is a game card on every device, keyboard only away from the TV |
| PD2 | **The name** | **Colony Run** (`colony-run`) as a working title; the children may well have a better one |
| PD3 | **Never `dev`**: built on `family` only, never merged, as WD1 | **Yes** |
| PD4 | **Two players at once** changes **WD5** ("one remote at a time") for this game only. The rest of the app stays with one remote | **Yes** [the change to WD5 confirmed by the owner, 2026-12-11] |
| PD5 | **Which astronauts first** | **All six** (Nova, Pip, Juno, Orion, Mira and Sol) at suit level 1, drawn in PG1; each child picks any of them on the start screen. **[CHANGED by owner, 2026-12-12: all six at suit level 1 in PG1, so the children can pick any of them]** (was: the children choose two; the other four in PG8) |
| PD6 | **Player 2's record**: a guest with a chosen school year, answers not recorded | **Yes for now.** The other way is a second sign-in on the same screen so both children's answers count. That is a large change (two sessions and leases at once) and could be a later phase if you want it |
| PD7 | **The art in the catalogue**, not the picture library (§4) | **Yes**: animated frames and tile sets need atlases, and Draw with Claude makes single pictures |
| PD8 | **How big**: 3 worlds of 3 levels and a boss | **Yes, but built one world at a time.** World 1 first and played with the children before Worlds 2 and 3 are drawn (changed by PD29: all three built first) |
| PD9 | **Levels written in the repo**, checked by a finishability test; no admin level designer in this stage | **Yes** |
| PD10 | **No fail state**: no lives and no timer, a bump instead of damage, and craters return you to the last beacon | **Yes**, as D4 for the other games |
| PD11 | **Questions per level**: 4 to 6 gates, optional crystals, about 3 at a boss; no typed answers | **Yes** |
| PD12 | **When** | **PG0 straight after WR2's gate, before WR3** [CONFIRMED by owner, 2026-12-11: "start PG0 after WR2"; was proposed after WR3]. The order of WR3, UX3 and PG1 onwards is settled at PG0's gate |
| PD13 | **New moves** (owner, 2026-12-12): sprint, double jump, spin by shaking the remote, zoom down | **Yes**, each with a keyboard key too (§3.4) |
| PD14 | **Hearts**: changes PD10. 3 for every child; none left goes back to the last beacon with full hearts, keeping stars and open gates | **Yes** [owner: "back to last beacons - and 3 hearts across all time"] |
| PD15 | **Tougher aliens**: 2 or 3 hits; a zoom down is 2 | **Yes** |
| PD16 | **Rumble and right answers heal** | **Yes** ("i want all the features") |
| PD17 | **Level pieces**: bounce pads, low gravity, crumbly floors, moving platforms, combos, oxygen bubbles, point to grab | **Yes** ("i want all the features"); combos give a heart, not a star [PROPOSAL] |
| PD18 | **Gates reach the sky**, so the new moves cannot skip one | **Yes** [PROPOSAL: Claude's, needed by PD13] |
| PD19 | **Order**: PG2A, PG2B, then two players (PG4) before the boss (PG3) | **Yes** (owner: "then we need to create this for two astronauts at once") |
| PD20 | **Power-ups** (owner, 2026-12-13: "just like how they work in mario ... space themed"): which ones | **All fifteen** (owner at PG4's gate, 2026-12-13: "i love it all ... i want all the powerups"): six blasters, six moving power-ups, three protections (§3.6) |
| PD21 | **Where they come from**: supply pods bumped from below or zoomed onto | **[PROPOSAL]** |
| PD22 | **A bump takes the power-up before a heart**; lost when the hearts run out and at each level's end | **[PROPOSAL]**, as the genre does |
| PD23 | **A right answer at a crystal drops a power-up** | **[PROPOSAL]**, so the bonus questions are worth more |
| PD24 | **Fire on a tap of the sprint button**; the rocket on the shake; suits recoloured, not redrawn | **[PROPOSAL]** |
| PD25 | **Order**: PG4 (two players), then PG4A (power-ups, each astronaut holding their own), then PG3 (the boss) | **Yes** (owner: "now we need two players and a series of powerups") |
| PD26 | **Three phases**: PG4A (pods, rules, the six blasters), PG4B (the moving ones and their level pieces), PG4C (the protections), each with its own gate, then PG3 (the boss) | **Yes** (PG4A approved 2026-12-24) |
| PD27 | **One release for PG4B and PG4C together**, after PG4C's gate, not one per phase [CHANGED from WD9's release per phase, for these two only] | **Yes** (owner 2026-12-24: "i will do a bigger release after all of these options"); then moved to the end by PD28 |
| PD28 | **No TV checks between phases from PG3 on**: Claude builds phase after phase, each with its checks, CI and gate row; the owner tests everything on prod at the end, after one release they dispatch [CHANGED: replaces PD27's release after PG4C, and each phase's TV sheet] | **Yes** (owner 2026-12-24: "happy to just keep going without testing - will test all on prod at the end") |
| PD29 | **Worlds 2 and 3 built now, before the children's playtest of World 1 (PG5)**; everything tested together at the end [CHANGED from PD8's "World 1 first and played with the children before Worlds 2 and 3 are drawn"] | **Yes** (owner 2026-12-27: "build worlds 2 and 3 now, test all at the end") |
| PD30 | **The places**: World 2 an ice moon (slippery ice, icicles), World 3 Mars (lava geysers that throw you up) | **Yes** (owner 2026-12-27, from three choices) |
| PD31 | **The bosses**: Clank for World 2 (his armour full, cracked, off), the Great Glorp for World 3 (armoured, bubbled, bare) | **Yes** (owner 2026-12-27, from three choices) |

## 8. Phases (stage PG)

Each phase is one gate, as before (build, run every local check, commit, push, CI green, gate summary, stop). Each
phase that changes the player ships in a family release the owner dispatches (as WD9), except PG4B and PG4C, which
ship together in one release after PG4C's gate (PD27).

| Phase | What | Exit criteria | Size |
|---|---|---|---|
| **PG0** | The decisions, ADR-0065, the phase entries. A **feel check** on a dev-only page (`platform-test.html`, never in the build): a grey-box level with a placeholder astronaut that runs and jumps by keyboard and by a remote held sideways | The owner answers §7 and, on the TV, says the run and jump feel right; the numbers are kept | S |
| **PG1** | **The art for World 1**: all six astronauts side-on at suit level 1 (PD5), the Moon's parallax layers and tiles, the gate, beacon, crystal and level end; the side-on check of the aliens' walks | The owner approves the gallery | M |
| **PG2** | **The game, one player, World 1's three levels**: the registry entry, the astronaut picked on the start screen (any of the six, PD5), the level format and its finishability test, moving, aliens, beacons, gates and crystals with the question panel, plays and the score, Home's card (PD1), My progress, pause, sound, reduced motion | A level played to the end by keyboard and by the fake remote in Playwright; the answers reach `SUM#` (API tests); axe clean | L |
| **PG2A** | **Moves and hearts** (§3.5, PD13–PD16): sprint, double jump, spin by shaking, zoom down, 3 hearts, tougher aliens, gates to the sky, rumble, a heart back for a right answer | Each move by keyboard and by the fake remote in Playwright (a shake from recorded motion); the levels still finishable; a level played to the end losing every heart once | M |
| **PG2B** | **Level pieces** (§3.5, PD17): bounce pads, low gravity, crumbly floors and cracked rocks, moving and falling platforms, stomp combos, oxygen bubbles, point to grab; World 1's levels redrawn to use them, with the art they need | Each piece unit tested; the levels finishable; a crystal grabbed by pointing in Playwright | M–L |
| **PG3** | **World 1's boss**: the arena and the boss fight with the shield taken down by right answers | The boss beaten by keyboard and by the fake remote | M |
| **PG4** | **Two players**: two remotes at once (or a remote and the keyboard), told apart; join and leave; the shared camera; gates in turn; the panel answering only its player's controller; R77's guest questions | A two-player level finished in Playwright with two fake remotes; the guest's answers recorded nowhere (API tests) | L |
| **PG4A** | **Power-ups: the blasters** (§3.6, PD20–PD26): supply pods, holding one and losing it to a bump, a right answer at a crystal drops one; the plasma blaster, frost blaster, bubble blaster, orbit disc, comet lobber and tractor beam; their art; World 1's levels given pods | Each blaster unit tested and used by keyboard and by the fake remote in Playwright; the levels finishable without any | L |
| **PG4B** | **Power-ups: moving** (§3.6): rocket pack, moon boots, comet dash, shrink ray, mega suit, gravity boots; tunnels, secret rooms and ceilings in World 1's levels; their art | Each unit tested and used by keyboard and by the fake remote; the levels finishable without any | L |
| **PG4C** | **Power-ups: protections** (§3.6): star shield, bubble helmet, satellite buddy, held on top of the others; their art | Each unit tested and used in Playwright | M |
| **PG5** | **Playtest of World 1 on the TV with the children**, one and two players, then fixes | The playtest notes answered | S |
| **PG6–PG7** | **Worlds 2 and 3**, one phase each: their art, three levels and a boss | As PG2 and PG3 for each world | M each |
| **PG8** | **Suit levels 2 and 3** side-on, if the children want them **[PROPOSAL]** (PD5 changed 2026-12-12: all six astronauts now come in PG1) | The gallery approved; each one played | M–L |

About eleven phases, two of them large. **Order** (PD19, owner 2026-12-12): PG2A, PG2B, then **PG4 (two players)
before PG3 (the boss)**, so the boss is built for one and two players and with the new moves. PD25 (owner
2026-12-13): **PG4, then the power-ups, then PG3**; PD26 splits the power-ups into PG4A, PG4B and PG4C; then PG5
onwards.

## 9. How it is tested

- **The physics and the rules are plain functions where they can be** (a jump's reach, a gate's turn, the camera's
  framing, the score), unit tested without a browser.
- **The finishability test** keeps every level winnable with the jump as tuned (§5).
- **Playwright** plays levels by keyboard, by one fake remote and by two fake remotes (the WR fake, with a second
  device). A test hook moves the astronaut to the next gate, as the other games' journeys answer quickly, so a
  journey does not depend on frame timing.
- **The owner and the children test on the television** at PG0, PG5 and each world's gate: the tests cannot show
  whether a jump feels fair.

## 10. Risks

| Risk | Answer |
|---|---|
| A jump feels unfair to a 5-year-old | The grace period, the early jump and no fail state; tuned on the TV in PG0 and the playtest |
| Two remotes through the DolphinBar have not been tried | **[UNVERIFIED]**: the bar has four slots and passes each remote through as its own device (WR0); the owner syncs a second remote in PG0, and the test page shows both |
| Two children argue over whose turn it is | The gate's colour and the panel's name say whose turn; only that child's controller answers |
| The art is the biggest cost | One world at a time (PD8), suit level 1 only at first (PD5; all six astronauts, 78 frames, in PG1) |
| The aliens' walks are not side-on | Checked in PG1; a side-on walk drawn only where needed |
| Phaser's physics and the battlefield's scene clash | The game is its own Phaser game on its own screen, as the battlefield is; nothing is shared but the atlases |
| Frame rate on the PC at 1920×1080 | Measured in PG0's feel check **[UNVERIFIED]** |
| Player 2's progress is not kept | PD6; a second sign-in is a later phase if wanted |

## 11. Out of scope

Touch controls; online or two-device play; a level designer in the admin; saving part-way through a level; the Wii
Remote's lights and speaker (owner, 2026-12-11: "for now i would leave it"; its rumble and shake came in with PG2A,
owner 2026-12-12); badges for this game; anything on `dev`.
