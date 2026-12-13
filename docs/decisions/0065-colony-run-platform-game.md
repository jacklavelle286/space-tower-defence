# 0065. Colony Run: a one- or two-player platform game with the questions woven in, on the games foundation
Status: Accepted (PD1–PD12 confirmed by the owner 2026-12-11, "all as recommended, start PG0 after WR2"; PG0 gate approved 2026-12-12, the two-remote check moved to PG4) · Date: 2026-12-11

Context: The owner, 2026-12-11, for the family edition: "it would be good to have a 1/2 player platform style game
like mario with the same questions interweaved - this will need new backgrounds but can reuse the same aliens,
astronauts bossess etc - again only on this laptop", and "i want to control and move the astronaut and have them jump
up and down". The games foundation (ADR-0061) already gives a registry, plays (R77–R79), decks from the bank, speech
for plays and one learning record. The battlefield's engine, Phaser 4.2.1, is in the player. The astronauts have idle
and attack frames only; the aliens and bosses walk in 6 frames [VERIFIED `docs/art/asset-catalogue.json`]. One
profile belongs to one sign-in [VERIFIED `api/shared/profile.py`]. Details in
[scope-platform-game.md](../plan/scope-platform-game.md).

Decision [CONFIRMED by owner, 2026-12-11, for PD1–PD12; the design details are PROPOSAL until each phase's gate]:
- **What**: an original side-scrolling platform game, working title Colony Run (`colony-run`, PD2): left, right and
  jump; jumping on an alien sends it back to its portal; a gate across the path opens on a right answer; a boss at
  each world's end whose shield right answers take down. No characters, items, layouts, sounds or look are borrowed
  from any existing game.
- **Where**: `family` only, never `dev` (PD3); its Home card only on a computer with Wii Remote mode on (PD1).
- **Questions** from the registry's decks, any type the panel draws but typed answers (PD11); a play is one level,
  recorded as any play is. **No fail state** (PD10): no lives, no timer.
- **Two players** on one screen (PD4, which changes WD5 for this game only): gates take turns, each child gets
  questions for their own year, and only that child's controller answers. Player 2 is a guest whose answers are
  never recorded; R77 gains an optional `guest: {schoolYear}` (PD6).
- **Art** hand-drawn SVG in the catalogue and atlases, not the picture library (PD7); all six astronauts at suit level 1 first (PD5; changed by the owner 2026-12-12, was two first);
  World 1 first, then Worlds 2 and 3 (PD8). **Levels** are text files in the repo, each checked by a finishability
  test; no admin level designer in this stage (PD9).
- **Movement** is the game's own tile physics, plain functions in tiles and seconds
  (`web/player/src/games/colony-run/`), not Phaser's Arcade Physics; Phaser only draws. [PG0, 2026-12-11: chosen so
  the same rules are unit tested and drive the finishability test, and so play is the same at any frame rate.]
- **Phases** PG0 (this ADR and a dev-only feel check), PG1 (World 1's art), PG2 (one player, World 1), PG3 (its
  boss), PG4 (two players), PG5 (playtest), PG6–PG7 (Worlds 2 and 3), PG8 (suit levels 2 and 3, if wanted). PG0 follows WR2's
  gate, before WR3 (PD12 as changed by the owner).

Amended 2026-12-12 at PG2's gate [CONFIRMED by owner, PD13–PD19]: after playing PG2 the owner asked for sprint,
a double jump, a spin by shaking the remote, a zoom down, tougher aliens and a health bar, and for all of Claude's
further ideas (rumble, right answers heal, bounce pads, low gravity, crumbly floors, moving platforms, combos, oxygen
bubbles, point to grab). **Hearts change PD10**: 3 for every child, and with none left the astronaut goes back to the
last beacon with full hearts, keeping its stars and open gates; there is still no timer and a level still always
ends. Gates reach the sky so the new moves cannot skip a question. The remote's rumble and accelerometer, out of
scope before, come in. New phases PG2A (moves and hearts) and PG2B (level pieces), then two players (PG4) before the
boss (PG3). Details in the scope's §3.5.

Consequences: A second remote through the DolphinBar must work (tried in PG0). The art is the largest cost, so it
comes a world at a time. Player 2's progress is not kept; a second sign-in is a later phase if wanted. The feel is
tuned by the owner on the television; the tests keep each level winnable with the tuned jump.
