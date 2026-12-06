# 0059. An astronaut maker, from the attack shapes the game already has
Status: Accepted (gates approved by owner 2026-12-06, "all approved"); was Proposed (decisions 1-7 confirmed by owner 2026-12-06: "go with all your recommendations, start AS1") · Date: 2026-12-06

Context: the owner, 2026-12-06: "i would like to be able to make new astronauts entirely through the admin UI also".
The makers scope ([§3.3](../plan/scope-asset-kinds-and-makers.md)) had proposed deferring an astronaut maker past
launch. The simulation already works from each class's `attack` shape, not its ID [VERIFIED
web/game-core/src/sim/battle.ts], and the Waves tab and the shop read the classes from the ruleset [VERIFIED
WaveSetsTab.tsx:20, Shop.tsx:15]. Three places know only the six classes:
- the player's art table [VERIFIED web/player/src/game/assets.ts:168, which throws for any other class];
- the shop card path [VERIFIED Shop.tsx:38];
- the test players' plans, by class ID [VERIFIED web/game-core/src/bot/board.ts:15-80, policies.ts:244-390].

Decision [PROPOSAL until the AS gate]:
1. A made astronaut has one of the five attack shapes (single, slow, blast, shield, buff) and three levels, as the
   six. No new behaviours.
2. It is data in a new ruleset version (`classes.<id>`), as made aliens and bosses are, with every stat inside the
   range the six use for its shape. No level may give more for its price than the six's best level of the same
   shape: damage per second per credit for single, slow and blast; shield per credit; buff per credit. The measure
   is checked against the six before it is fixed, as AB4 measured the five bosses.
3. Art: one AI drawing per level with the Astronaut picture kind; levels 2 and 3 are redrawn from the one before
   with a change note. The shared animator makes a 4-frame idle loop and a 4-frame action from each drawing. The shop
   card and its locked card are made from level 1.
4. Balance: the bounds, plus the test players buying a made astronaut as its "twin". The twins are Nova (or Orion
   from a 4-tile range), Pip, Juno, Mira and Sol by shape. Every level's publish checks then include it, as made
   aliens rely on the level checks (AB1). There is no separate trial.
5. A made astronaut appears only in levels where the owner ticks it. A level offers at most 6 astronauts (the
   shop's room, to be measured), with different initials (the shop's keys), and Nova always. The built-in campaign
   and endless mode keep the six.
6. It uses its twin's sound. No beam is drawn (as for five of the six today).
7. The order changes ADR-0058: Stage AS comes before Phase 65, then 65-74 continue. This puts it in before
   Phase 74's data freeze.

Alternatives:
- Re-skins of the six with new names only: simpler, but not "make new astronauts".
- New attack behaviours: each one is engine, renderer, bot and balance work, and puts C5's balance rules at risk.
- A balance trial per astronaut, like the boss trial: a made astronaut is bought in every wave, not met in one, so
  the level checks are the right place.

Consequences:
- The server's rules do not change (bounds are built from the ruleset).
- New: an astronaut item and its routes; the publisher's `publishAstronaut`; an admin page; a renderer and bot path
  for classes without art of their own; two animator pose lists.
- Each publish is a new ruleset version (as AM1); saved runs keep theirs.
- Made frames will look simpler than the six hand-drawn astronauts.
