# 0057. Alien abilities and a boss maker, from the abilities the game already has
Status: Accepted (gates approved by owner 2026-12-06, "all approved"); was Proposed (decisions 1-6 confirmed by owner 2026-12-05: "go with your recommendations") · Date: 2026-12-05

Context: the owner, 2026-12-05: "plan the boss maker and alien abilities so we have it completely ready". The alien
maker (AM1, ADR-0041) makes plain aliens only: `traits: {}` and stats inside limits.json `alienMaker`, a limit set
when the made aliens' rules were mechanics 1. The game now runs mechanics 4 (ruleset r4) [VERIFIED
web/game-core/src/data/game-data.ts:41], whose simulation already applies every ability of C6.1 (armour, flying, bubble
layers, cluster, healer, splitter and carrier children) and every boss behaviour of C7 (phases at health thresholds
with speed and armour, and on entering a phase: own bubble layers, bubble gifts, releases; releases on defeat). The
abilities' visual cues are read from the rules, not from the alien's type [VERIFIED web/player/src/game/BattleScene.ts:
560, 594, 706-740], so a made alien with an ability shows it. Boss art is a table of the five bosses' hand-drawn
assets by boss ID [VERIFIED web/player/src/game/assets.ts:239-281]: a made boss has none. scope-asset-kinds-and-makers
§3.2 had proposed no boss maker; this ADR replaces that proposal.

Decision [PROPOSAL until the AB gate]:
1. Abilities are the existing ones only, offered as data: armour, flying, bubble layers, cluster, healer, splitter
   (releases plain aliens on defeat) and carrier (cargo on defeat). New behaviours that need engine code (teleporting,
   invisibility, attacking astronauts) stay out: C7 and prompt.md:403 forbid aliens that harm astronauts.
2. Bounds keep C6.5 and C17.4 true (no alien needs a class to beat it): armour 1-5 (every hit still does 1), bubble
   layers 1-4, healer 2-8 health within 1-2 tiles every 2-5 s, children 1-4 plain aliens (made ones included, never a
   splitter or carrier, so descendants stay two generations deep, C6.3), at most two abilities, never splitter and
   carrier together. Stats bounds widen with abilities only where the catalogue does (a carrier's health to 120).
3. A made boss is data in a new ruleset version, as a made alien is: `bosses.<id>` with health, speed, leak, bounty
   and 2-4 phases, each from the effects C7 uses (speed x1.0-1.4, armour 0-5, own bubbles 0-10, a bubble gift of one
   layer within 2 tiles, releases of up to 14 aliens in all, as many as the Mothership's; 8 until AB4 found the
   Mothership and the Great Glorp over it, 2026-12-05), and releases on defeat. Bosses keep C7's rules: they walk
   the route, never harm astronauts or pads, and fire nothing.
4. Boss art: one drawing per phase, the first drawn with a new Boss picture kind and each later phase redrawn from the
   one before with a change note ("its plates fall off", "it turns pink and steams"), so every phase change is
   readable from shape (C7); the shared animator makes each phase's walk. The renderer draws any boss without its own
   art from the manifest (`boss-<id>-p<n>-walk`), with the generic phase burst and arrival ring.
5. Publishing a boss is refused unless the competent player (C17.2) beats a standard test wave with it at 0% learning
   with a margin of at least 1.15, with any single class removed too (C17.4), on the game's own simulation.
   Decided while building AB4 (2026-12-05), from measuring the five bosses: a made boss says which boss wave it is
   for (10-50) and is tried there (at a fixed wave 30 the Mothership and the Great Glorp themselves fail); the bar is
   "at least as fair as the five", a margin of 1.10 with every class and 0.90 with any one removed (Nova, the
   starting class, never is), which all five pass in their own waves (1.13-2.08, and 0.91 at worst).
6. Made bosses appear only in waves the owner puts them in; the wave maker's "a boss every tenth wave" keeps the five
   built-in bosses unless the owner picks made ones.

Alternatives: a fixed set of re-skins of the five bosses (simpler, but not the owner's "full boss creation"); new
ability code (each new behaviour is engine, renderer, bounds and balance work, and risks the C6.5 rule).

Consequences: no server rule changes (bounds are built from the ruleset by game-core, and the publisher already
rebuilds them for every playable planet when a ruleset changes); new data in the alien item and a boss item; two admin
pages; a renderer path for made bosses; a picture kind; balance runs at publish. Each publish is a new ruleset version
(as AM1); saved runs keep theirs.

Owner 2026-12-05, with the confirmation: "retain the ability to complete full levels with one click - if i have created
aliens, bosses, backgrounds etc beforehand": Make the whole level for me and Make it all again use the owner's made
aliens, bosses and backgrounds (AB5).
