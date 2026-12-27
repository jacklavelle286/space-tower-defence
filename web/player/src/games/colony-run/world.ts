// One Colony Run level being played (PG2, scope-platform-game.md §3): the astronaut, the aliens, the gates, crystals,
// beacons and the end, stepped in tiles and seconds. Plain code with no drawing, so it is tested without a browser;
// the scene (scene.ts) draws it and the screen (ColonyRun.tsx) asks the questions.
//
// Walking into a closed gate, or touching a crystal, stops the level until the screen says the question is over: the
// gate then opens whatever the answer (no fail state, PD10), and the crystal pops. A beacon lights when the astronaut
// passes it, and a fall into a crater brings the astronaut back to the last one lit (or the start).
//
// PG2A (scope §3.5): three hearts. An alien's bump costs one; with none left the astronaut goes back to the last beacon
// with three again, its stars and open gates kept. A right answer gives one back (the screen calls `heal`). Jumping
// on an alien, a spin and a zoom down hit it; tougher aliens take more than one hit.
//
// PG2B (scope §3.5): the level pieces. A zoom down breaks crumbly floor and cracked rock (a spin breaks a rock too);
// moving walkways carry whoever stands on them, falling ones drop; three aliens jumped on without touching the ground
// is a combo, and a heart back; an oxygen bubble gives a heart back; a crystal pointed at with the remote is pulled in.
//
// PG4 (scope §3.3): a second astronaut joins and leaves. Each has its own hearts, moves, combo and crystal pulled in;
// the gates, crystals, beacons and aliens are the level's. A closed gate stops both and is answered by whoever's turn it
// is (`gateTurn`: they alternate, gate by gate); a crystal by whoever reached it. One who falls, or runs out of hearts,
// comes back beside the other where the other last stood (or at the last beacon); one left more than SPREAD tiles
// behind floats up beside the other. Every event says whose it was (`player`: 0 or 1).
//
// PG4A (scope §3.6): power-ups. A supply pod bumped from below or zoomed onto pops out a capsule; touching one gives its
// power-up, one held at a time. A tap of the sprint button fires it (the shots are powers.ts's). A bump takes the
// power-up before a heart; with no hearts left it is lost too. A frozen alien is a block to stand on (a zoom down
// shatters it); one caught in a bubble pops when landed on; the tractor beam holds one up over the astronaut's head and
// throws it. A right answer at a crystal drops a capsule (`dropPower`).
//
// PG4B (scope §3.6): the moving power-ups. The power-up held sets the astronaut's gear (hero.ts): the rocket pack and
// the moon boots change its jumps; a tap of sprint dashes (the comet dash) or turns gravity over (the gravity boots);
// the shrink ray makes it small, to fit the tunnels into the secret rooms; the mega suit makes it big for a while, and
// it walks through aliens and cracked rocks. Losing the power-up puts all that back. A secret room shows itself the
// first time an astronaut steps into it.
//
// PG4C (scope §3.6): the protections, held on top of the power-up (`guard`, one at a time). The star shield: for a
// while nothing hurts, every alien touched goes back to its portal, and the run is faster. The bubble helmet takes the
// next bump, before the power-up and the hearts, then pops. The satellite buddy circles for a while and zaps an alien
// near enough, once a second.
import { ALIEN_H, ALIEN_W, type Alien, alienAt, free, FROZEN_MS, frozen, hit, SPIN_REACH, stepAlien, touch, whoosh } from "./aliens";
import { beaten, type Boss, bossAt, type BossKind, HIT_BOUNCE, hitBoss, SHIELD_BOUNCE, shieldUp, stepBoss, touchBoss } from "./boss";
import { DEFAULT_FEEL, type Feel } from "./feel";
import {
  blocks,
  bump,
  dash,
  DASH_SPEED,
  dashing,
  flip,
  type Hero,
  HERO_H,
  HERO_W,
  heroAt,
  JumpTiming,
  MEGA,
  type Moves,
  NO_MOVES,
  ownBox,
  POUND_HANG_MS,
  pounding,
  resize,
  SMALL,
  spinning,
  standAt,
  stepHero,
  type Surface,
} from "./hero";
import { breakableAt, breakCells, type Cell, key, type Level, openGate, podAt, solidAt, standable } from "./level";
import {
  type Bubble,
  bubbleAt,
  bubbleHere,
  BUBBLE_BACK_MS,
  geyserPhase,
  GEYSER_HEIGHT,
  type Icicle,
  icicleAt,
  icicleBox,
  overGeyser,
  type Platform,
  platformAt,
  smash,
  stepIcicle,
  stepPlatform,
  surfaceOf,
  touchesBubble,
  underIcicle,
} from "./pieces";
import {
  type Capsule,
  CAPSULE_POP,
  CAPSULE_SLIDE,
  fire,
  isBlaster,
  isMover,
  isProtection,
  MAX_OUT,
  overlapsAlien,
  type Pod,
  podsOf,
  POWERS,
  type PowerKind,
  type ProtectionKind,
  SHOT_DAMAGE,
  type Shot,
  stepCapsule,
  stepShot,
  touchesCapsule,
  tractorTarget,
} from "./powers";
import { standsAt } from "./reach";

/** The level's clock moves in steps this long (s), at any frame rate. */
export const STEP = 1 / 120;
/** A crystal is touched within this much of its middle (tiles). */
const CRYSTAL_REACH = 0.45;
/** Jumping on an alien bounces the astronaut up this high (tiles), higher with jump held. */
const BOUNCE = 1.2;
const BOUNCE_HELD = 2.2;
/** Hearts, for every child (owner, 2026-12-12: "3 hearts across all time"). */
export const HEARTS = 3;
/** A zoom down landing on an alien hits it this many times. */
const POUND_DAMAGE = 2;
/** Aliens jumped on without touching the ground for a combo (a heart back; PG2B). */
export const COMBO = 3;
/** A crystal can be pulled in from this far (tiles, middle to middle), and takes this long to arrive (ms). */
export const GRAB_RANGE = 8;
export const GRAB_MS = 450;
/** PG4: an astronaut this far behind the other (tiles, middle to middle) floats up beside it [ASSUMPTION: the camera
 *  shows both up to here; to tune on the TV]. */
export const SPREAD = 18;
/** PG4A: landing on an alien caught in a bubble pops it with a bounce this high (tiles). */
const BUBBLE_BOUNCE = 4;
/** A lifted alien floats this far above the astronaut's head (tiles), easing there at this rate (a share a second). */
const LIFT_GAP = 0.15;
const LIFT_EASE = 14;
/** PG4B [ASSUMPTION: to tune on the TV]: the mega suit lasts this long once grown (ms); gravity stays over this long at
 *  most (ms); the moon boots' shockwave reaches this far either side (tiles, from the astronaut's middle to an alien's
 *  edge) and this far up or down from the feet. */
export const MEGA_MS = 10_000;
export const FLIP_MS = 8000;
export const SHOCK_REACH = 2;
const SHOCK_UP = 0.6;
/** PG4C [ASSUMPTION: to tune on the TV]: how long the star shield and the satellite buddy last (ms; the bubble helmet
 *  lasts until it is bumped); the buddy zaps an alien whose middle is this near the astronaut's (tiles), once each
 *  BUDDY_MS. */
export const GUARD_MS: Readonly<Record<ProtectionKind, number>> = { star: 8000, helmet: Number.POSITIVE_INFINITY, buddy: 20_000 };
export const BUDDY_REACH = 2.5;
export const BUDDY_MS = 1000;

/** Which astronaut: 0 is player 1 (the signed-in child), 1 player 2 (the guest). */
export type PlayerIndex = 0 | 1;

/** One astronaut and what is its own. */
export interface Player {
  readonly hero: Hero;
  readonly timing: JumpTiming;
  hearts: number;
  /** Aliens jumped on since it last touched the ground (PG2B). */
  combo: number;
  /** The crystal it pulled in, held while its question is open. */
  held: number | null;
  /** When it last came back from a fall (the clock), for the scene to float it in. */
  returnedAt: number;
  /** Where it last stood on solid ground (the other comes back beside it). */
  stood: { x: number; y: number } | null;
  /** PG4A: the power-up it holds, or null; the sprint button as last read (a new press fires); the alien its tractor
   *  beam holds up, or null. */
  power: PowerKind | null;
  fireWas: boolean;
  lifting: number | null;
  /** PG4B: until when the mega suit lasts (0 until it has grown), until when gravity stays over, and the aliens this
   *  comet dash has hit already (once each). */
  megaUntil: number;
  flipUntil: number;
  readonly rammed: Set<number>;
  /** PG4C: the protection held, until when it lasts, when the satellite buddy next zaps, and its last zap (where the
   *  alien was, in tiles, and when; for the scene). */
  guard: ProtectionKind | null;
  guardUntil: number;
  buddyNext: number;
  buddyZap: { x: number; y: number; at: number } | null;
}

function playerAt(hero: Hero): Player {
  return {
    hero,
    timing: new JumpTiming(),
    hearts: HEARTS,
    combo: 0,
    held: null,
    returnedAt: Number.NEGATIVE_INFINITY,
    stood: null,
    power: null,
    fireWas: false,
    lifting: null,
    megaUntil: 0,
    flipUntil: 0,
    rammed: new Set(),
    guard: null,
    guardUntil: 0,
    buddyNext: 0,
    buddyZap: null,
  };
}

export type WorldEvent = (
  | {
      readonly kind:
        | "jumped"
        | "doubleJumped"
        | "landed"
        | "spun"
        | "pound"
        | "pounded"
        | "bump"
        | "outOfHearts"
        | "fellBack"
        | "bounced"
        | "end"
        /** PG4B: the rocket pack blasted; a comet dash began; gravity turned over, or came back the right way up. */
        | "rocket"
        | "dashed"
        | "flipped"
        | "righted";
    }
  /** PG2B: crumbly floor or a rock broken (`cells`); a combo or a bubble (`healed`: a heart came back); a crystal
   *  pulled in by pointing (`index`). */
  | { readonly kind: "broke"; readonly cells: readonly Cell[] }
  | { readonly kind: "combo" | "bubble"; readonly healed: boolean }
  | { readonly kind: "grab"; readonly index: number }
  /** An alien hit by a jump on top, a spin or a zoom down; `gone`: it whooshed back to its portal. */
  | { readonly kind: "stomp" | "spinHit"; readonly gone: boolean }
  | { readonly kind: "beacon" | "gate" | "crystal"; readonly index: number }
  /** PG4: an astronaut joined, left, or was brought up beside the other. */
  | { readonly kind: "joined" | "left" | "carried" }
  /** PG4A: a supply pod popped a capsule (`index`: the pod); a power-up taken, lost to a bump, or fired (the tractor
   *  beam's throw); an alien lifted by the tractor beam; a shot hit an alien (`gone`: back to its portal; frozen or
   *  caught say so by `power`); a frozen alien shattered by a zoom down. */
  | { readonly kind: "pod"; readonly index: number }
  | { readonly kind: "powerUp" | "powerLost" | "fired"; readonly power: PowerKind }
  | { readonly kind: "zapped"; readonly power: PowerKind; readonly gone: boolean }
  | { readonly kind: "lifted" | "shattered" }
  /** PG4B: the moon boots' shockwave (`hits`: the aliens it reached); an alien met by a comet dash or the mega suit
   *  (`gone`: back to its portal); the mega suit wore off; a secret room found (`index`). */
  | { readonly kind: "shockwave"; readonly hits: number }
  | { readonly kind: "rammed"; readonly gone: boolean }
  | { readonly kind: "wornOff"; readonly power: PowerKind }
  | { readonly kind: "secret"; readonly index: number }
  /** PG4C: a protection taken, or gone (worn off, or the bubble helmet popped by a bump); an alien zapped by the
   *  satellite buddy (`gone`: back to its portal). */
  | { readonly kind: "guardUp" | "guardGone"; readonly guard: ProtectionKind }
  | { readonly kind: "buddyZap"; readonly gone: boolean }
  /** PG3: the boss. A shield crystal touched (its question is asked); the shield weaker (`left`: questions still to
   *  ask; 0, down); the astronaut bounced off the shield, or off the boss itself flashing or by the star shield or mega
   *  suit; a jump on it that hit (`left`: jumps still to go); beaten (the airlock opens); a hop; the shake before a
   *  charge (PG6), and the charge. */
  | { readonly kind: "shield"; readonly index: number }
  | { readonly kind: "shieldWeaker"; readonly left: number }
  | { readonly kind: "bossShield" | "bossBounce" | "bossBeaten" | "bossHop" | "bossWarn" | "bossCharge" }
  /** PG6: an icicle let go, or smashed (on the ground or an astronaut); PG7: a geyser threw an astronaut up. */
  | { readonly kind: "icicleFell" | "icicleSmashed" | "geyser" }
  | { readonly kind: "bossHit"; readonly left: number }
) & {
  /** Whose it was (PG4); 0 when not said. */
  readonly player?: PlayerIndex;
};

/** What the level is waiting for: the question at a gate or a crystal, and whose it is (PG4). */
export type Waiting = { readonly kind: "gate" | "crystal" | "shield"; readonly index: number; readonly player: PlayerIndex } | null;

/** PG3: a shield crystal shows this long after the last one's question ends (ms) [ASSUMPTION]. */
export const SHIELD_GAP_MS = 2000;

export class World {
  level: Level;
  /** The astronauts playing: player 1, and player 2 while joined (PG4). */
  readonly players: Player[];
  readonly aliens: Alien[];
  readonly gatesOpen: boolean[];
  readonly crystalsTaken: boolean[];
  readonly beaconsLit: boolean[];
  /** The level's clock (ms). */
  clock = 0;
  waiting: Waiting = null;
  ended = false;
  /** The fastest player 1 has run since the tests' hook last asked (tiles a second): a sprint shows here. */
  topSpeed = 0;
  /** PG2B: the moving and falling walkways, the oxygen bubbles, the last bounce pad used (for the scene) and the
   *  crystal being pulled in (and by whom). */
  readonly platforms: Platform[];
  readonly bubbles: Bubble[];
  /** PG6: the icicles. */
  readonly icicles: Icicle[];
  lastBounce: { col: number; row: number; at: number } | null = null;
  pulling: { index: number; from: number; player: PlayerIndex } | null = null;
  /** PG4A: the supply pods, the capsules out, and the shots flying. */
  readonly pods: Pod[];
  /** PG4B: the secret rooms found so far, and the last moon boots' shockwave (where, in tiles, and when; for the
   *  scene). */
  readonly secretsFound: boolean[];
  lastShock: { x: number; y: number; at: number } | null = null;
  capsules: Capsule[] = [];
  shots: Shot[] = [];
  /** PG3: the boss (null: no boss here); the shield crystals asked so far (the one showing is the next in turn), and
   *  when the next shows. */
  readonly boss: Boss | null;
  shieldsAsked = 0;
  shieldShowsAt = 0;
  #nextId = 1;
  /** Which blaster the next right answer at a crystal drops (they come in turn). */
  #nextDrop = 0;
  #checkpoint: { x: number; y: number };
  readonly #feel: Feel;

  /** `pods`: what the level's supply pods hold, left to right (the level file's list); `boss`: which boss stands at the
   *  level's X (PG3). */
  constructor(level: Level, feel: Feel = DEFAULT_FEEL, pods: readonly PowerKind[] = POWERS, boss: BossKind = "bubbla") {
    this.level = level;
    this.#feel = feel;
    const hero = heroAt(level.start.col, level.start.row);
    this.players = [playerAt(hero)];
    this.#checkpoint = { x: hero.x, y: hero.y };
    this.aliens = level.aliens.map(alienAt);
    this.gatesOpen = level.gates.map(() => false);
    this.crystalsTaken = level.crystals.map(() => false);
    this.beaconsLit = level.beacons.map(() => false);
    this.platforms = level.platforms.map(platformAt);
    this.bubbles = level.bubbles.map(bubbleAt);
    this.icicles = level.icicles.map(icicleAt);
    this.pods = podsOf(level.pods, pods);
    this.secretsFound = level.secrets.map(() => false);
    this.boss = level.boss === null ? null : bossAt(boss, level.boss);
  }

  /** PG3: the shield crystal showing (its index in the level's list, and its place), if one is. */
  get shieldCrystal(): { index: number; cell: Cell } | null {
    const boss = this.boss;
    const spots = this.level.shields;
    if (boss === null || !shieldUp(boss) || spots.length === 0 || this.clock < this.shieldShowsAt) return null;
    const index = this.shieldsAsked % spots.length;
    return { index, cell: spots[index] as Cell };
  }

  /** PG3: whose question the next shield crystal is: with two astronauts they take turns (the first is player 1's). */
  get shieldTurn(): PlayerIndex {
    return this.twoPlayers && this.shieldsAsked % 2 === 1 ? 1 : 0;
  }

  /** PG3: a shield crystal's question is over (whatever the answer, as a gate's; or there was none): the shield is
   *  weaker, and the next crystal shows a moment later. */
  weakenShield(): WorldEvent | null {
    const boss = this.boss;
    if (boss === null || !shieldUp(boss)) return null;
    boss.shield -= 1;
    this.shieldsAsked += 1;
    this.shieldShowsAt = this.clock + SHIELD_GAP_MS;
    if (this.waiting?.kind === "shield") this.waiting = null;
    return { kind: "shieldWeaker", left: boss.shield };
  }

  /** Player 1's astronaut. */
  get hero(): Hero {
    return this.#player(0).hero;
  }

  /** Player 1's hearts. */
  get hearts(): number {
    return this.#player(0).hearts;
  }

  set hearts(n: number) {
    this.#player(0).hearts = n;
  }

  /** When player 1 last came back from a fall. */
  get returnedAt(): number {
    return this.#player(0).returnedAt;
  }

  /** Player 1's aliens jumped on since last on the ground. */
  get combo(): number {
    return this.#player(0).combo;
  }

  #player(i: number): Player {
    const p = this.players[i];
    if (p === undefined) throw new Error(`no player ${i + 1}`);
    return p;
  }

  /** Two astronauts playing (PG4). */
  get twoPlayers(): boolean {
    return this.players.length > 1;
  }

  /** Stopped for a question or at the end. */
  get still(): boolean {
    return this.waiting !== null || this.ended;
  }

  /** PG4: whose question a gate is. With two astronauts they take turns, gate by gate (the first is player 1's). */
  gateTurn(index: number): PlayerIndex {
    return this.twoPlayers && index % 2 === 1 ? 1 : 0;
  }

  /** PG4: player 2 joins beside player 1 (a tile behind where there is ground there, else at the same place), floating
   *  in. False if already playing. */
  join(): boolean {
    if (this.twoPlayers) return false;
    const one = this.hero;
    const col = Math.floor(one.x + one.w / 2) - one.facing;
    const row = Math.round(one.y + one.h) - 1;
    const behind = standsAt(this.level, col, row) ? heroAt(col, row) : null;
    const at = behind ?? ownBox(one);
    const hero: Hero = { ...heroAt(0, 0), x: at.x, y: at.y, facing: one.facing };
    const two = playerAt(hero);
    two.returnedAt = this.clock;
    this.players.push(two);
    return true;
  }

  /** PG4: player 2 leaves (from the pause); player 1 carries on alone, and the gates are all theirs again. */
  leave(): boolean {
    if (!this.twoPlayers) return false;
    this.#drop(this.#player(1));
    this.shots = this.shots.filter((s) => s.owner !== 1);
    this.players.splice(1);
    if (this.pulling?.player === 1) this.pulling = null;
    return true;
  }

  /** One step of STEP seconds, with each player's moves (player 2's, while joined). Nothing moves while a question is
   *  open. */
  step(moves: Moves, moves2: Moves = NO_MOVES): WorldEvent[] {
    if (this.still) return [];
    const events: WorldEvent[] = this.#told.splice(0);
    this.clock += STEP * 1000;
    for (const alien of this.aliens) stepAlien(alien, STEP, this.clock, this.level);
    if (this.boss !== null) {
      const b = stepBoss(this.boss, STEP, this.clock, this.level);
      if (b.hopped) events.push({ kind: "bossHop" });
      if (b.warned) events.push({ kind: "bossWarn" });
      if (b.charged) events.push({ kind: "bossCharge" });
    }

    // The walkways move first, carrying whoever stands on one (not into a wall).
    this.platforms.forEach((p, i) => {
      stepPlatform(p, STEP, this.clock, this.players.some((pl) => pl.hero.riding === i), this.level.height);
      for (const { hero } of this.players) {
        if (hero.riding !== i) continue;
        if (!this.#wallAt(hero, hero.x + p.dx, hero.y)) hero.x += p.dx;
        hero.y += p.dy;
      }
    });
    // The icicles (PG6): one shakes once an astronaut passes under it, then falls.
    for (const ic of this.icicles) {
      const shaken = this.players.some(({ hero }) => underIcicle(hero, ic));
      const happened = stepIcicle(ic, STEP, this.clock, shaken, (col, row) => solidAt(this.level, col, row), this.level.height);
      if (happened === "fell") events.push({ kind: "icicleFell" });
      if (happened === "smashed") events.push({ kind: "icicleSmashed" });
    }
    // A frozen alien is a block of ice to stand on (PG4A), after the walkways among the surfaces.
    const iced = this.aliens.flatMap((a, i) => (frozen(a, this.clock) ? [i] : []));
    const surfaces: Surface[] = [...this.platforms.map(surfaceOf), ...iced.map((i) => iceOf(this.aliens[i] as Alien))];
    for (const [i, player] of this.players.entries()) {
      const who = i as PlayerIndex;
      const say = (e: WorldEvent) => events.push(whose(e, who));
      this.#stepPlayer(player, who, who === 0 ? moves : moves2, surfaces, iced, say);
    }
    this.#keepTogether(events);
    this.#stepShots(events);
    this.#stepCapsules(events);

    const at = (who: PlayerIndex) => this.#player(who).hero;
    this.level.beacons.forEach((beacon, index) => {
      if (this.beaconsLit[index]) return;
      const by = this.players.findIndex((p) => p.hero.x + p.hero.w / 2 >= beacon.col + 0.5);
      if (by < 0) return;
      // Passed (at any height): the beacon lights, and a fall comes back here, standing beside it.
      this.beaconsLit[index] = true;
      const back = heroAt(beacon.col, beacon.row);
      if (index === this.#lastLit()) this.#checkpoint = { x: back.x, y: back.y };
      events.push(whose({ kind: "beacon", index }, by as PlayerIndex));
    });

    for (const [who] of this.players.entries()) {
      const hero = at(who as PlayerIndex);
      const gate = this.level.gates.findIndex((g, i) => !this.gatesOpen[i] && touchesGate(hero, g));
      if (gate < 0) continue;
      this.waiting = { kind: "gate", index: gate, player: this.gateTurn(gate) };
      for (const p of this.players) p.hero.vx = 0;
      events.push(whose({ kind: "gate", index: gate }, this.gateTurn(gate)));
      return events;
    }
    // A crystal being pulled in asks once it arrives; one touched asks at once, of whoever touched it.
    const pulled = this.pulling;
    if (pulled !== null && this.clock - pulled.from >= GRAB_MS) {
      this.pulling = null;
      this.#player(pulled.player).held = pulled.index;
      this.waiting = { kind: "crystal", index: pulled.index, player: pulled.player };
      events.push(whose({ kind: "crystal", index: pulled.index }, pulled.player));
      return events;
    }
    for (const [who, player] of this.players.entries()) {
      const crystal = this.level.crystals.findIndex((c, i) => !this.crystalsTaken[i] && pulled?.index !== i && touchesCrystal(player.hero, c));
      if (crystal < 0) continue;
      this.waiting = { kind: "crystal", index: crystal, player: who as PlayerIndex };
      events.push(whose({ kind: "crystal", index: crystal }, who as PlayerIndex));
      return events;
    }
    // PG3: a shield crystal touched asks its question, of whoever's turn it is.
    const shield = this.shieldCrystal;
    if (shield !== null && this.players.some((p) => touchesCrystal(p.hero, shield.cell))) {
      const turn = this.shieldTurn;
      this.waiting = { kind: "shield", index: shield.index, player: turn };
      for (const p of this.players) p.hero.vx = 0;
      events.push(whose({ kind: "shield", index: shield.index }, turn));
      return events;
    }
    // The airlock: shut until the boss is beaten, where there is one.
    const end = this.boss === null || beaten(this.boss) ? this.level.end : null;
    const finisher = end === null ? -1 : this.players.findIndex((p) => touchesEnd(p.hero, end));
    if (finisher >= 0) {
      this.ended = true;
      for (const p of this.players) p.hero.vx = 0;
      events.push(whose({ kind: "end" }, finisher as PlayerIndex));
    }
    return events;
  }

  /** One astronaut's step: its moves, the pieces under it, the aliens and bubbles it meets. With its hearts run out,
   *  the rest of the aliens are not met this step. */
  #stepPlayer(player: Player, who: PlayerIndex, moves: Moves, surfaces: Surface[], iced: readonly number[], say: (e: WorldEvent) => void): void {
    const hero = player.hero;
    this.#wear(player, say);
    if (player.guard !== null && this.clock >= player.guardUntil) this.#unguard(player, say);
    hero.fast = player.guard === "star";
    if (dashing(hero, this.clock)) this.#breakAhead(hero, say);
    const feetBefore = hero.y + hero.h;
    const safe = this.#safeFor(who);
    hero.safe = { ...safe };
    const e = stepHero(hero, moves, STEP, this.clock, this.level, this.#feel, player.timing, surfaces);
    // Standing on solid ground this step (stepHero says where): somewhere for the other to come back beside.
    if (e.stood) player.stood = { ...hero.safe };
    hero.safe = { ...safe };
    if (who === 0) this.topSpeed = Math.max(this.topSpeed, Math.abs(hero.vx));
    if (e.jumped) say({ kind: "jumped" });
    if (e.doubled) say({ kind: "doubleJumped" });
    if (e.spun) say({ kind: "spun" });
    if (e.pound) say({ kind: "pound" });
    if (e.pounded) say({ kind: "pounded" });
    if (e.landed) say({ kind: "landed" });
    if (e.rocket) say({ kind: "rocket" });
    if (e.righted) say({ kind: "righted" });
    if (e.shockwave) {
      this.lastShock = { x: hero.x + hero.w / 2, y: hero.y + hero.h, at: this.clock };
      say({ kind: "shockwave", hits: this.#shockwave(hero) });
    }
    if (player.power === "mega") this.#breakBeside(hero, say, 0.15);
    this.#findSecret(hero, say);
    if (e.bounced) {
      this.lastBounce = { col: Math.floor(hero.x + hero.w / 2), row: Math.round(hero.y + hero.h) - 1, at: this.clock };
      say({ kind: "bounced" });
    }
    if (e.pounded) this.#breakUnder(hero, say);
    if (spinning(hero, this.clock)) this.#breakBeside(hero, say);
    // PG4A: a supply pod bumped from below by the head, or zoomed onto, pops out its capsule; a zoom down onto a frozen
    // alien shatters it.
    for (const cell of e.bonked) this.#openPod(cell, hero, say);
    if (e.pounded) {
      const row = Math.round(hero.y + hero.h);
      for (let col = Math.floor(hero.x); col <= Math.floor(hero.x + hero.w - 1e-6); col += 1) this.#openPod({ col, row }, hero, say);
      const on = hero.riding === null ? undefined : iced[hero.riding - this.platforms.length];
      const alien = on === undefined ? undefined : this.aliens[on];
      if (alien !== undefined) {
        whoosh(alien, this.clock);
        hero.riding = null;
        hero.onGround = false;
        say({ kind: "shattered" });
      }
    }
    // Riding a block of ice is standing, not a walkway to carry it.
    if (hero.riding !== null && hero.riding >= this.platforms.length) hero.riding = null;
    this.#firePower(player, who, moves, say);
    if (hero.onGround) player.combo = 0;
    if (e.fellBack) {
      player.returnedAt = this.clock;
      say({ kind: "fellBack" });
    }

    const mega = (player.power === "mega" && player.megaUntil > 0) || player.guard === "star";
    const ramming = dashing(hero, this.clock);
    let out = false;
    for (const [i, alien] of this.aliens.entries()) {
      const met = touch(hero, feetBefore, alien, this.clock);
      if (met !== null && mega) {
        // The mega suit (PG4B) and the star shield (PG4C): every alien met goes back to its portal.
        whoosh(alien, this.clock);
        say({ kind: "rammed", gone: true });
      } else if (met !== null && ramming) {
        // A comet dash: a hit for each alien it goes through, once.
        if (player.rammed.has(i)) continue;
        player.rammed.add(i);
        say({ kind: "rammed", gone: hit(alien, 1, this.clock) });
      } else if (met === "stomp" && alien.caughtFrom !== null) {
        // Caught in a bubble (PG4A): it pops, with a big bounce, and the alien is gone.
        whoosh(alien, this.clock);
        hero.poundFrom = null;
        hero.vy = -Math.sqrt(2 * this.#feel.gravity * BUBBLE_BOUNCE);
        say({ kind: "stomp", gone: true });
      } else if (met === "stomp") {
        const zoomed = pounding(hero);
        const gone = hit(alien, zoomed ? POUND_DAMAGE : 1, this.clock);
        hero.poundFrom = null;
        hero.vy = -Math.sqrt(2 * this.#feel.gravity * (moves.jump ? BOUNCE_HELD : BOUNCE));
        say({ kind: "stomp", gone });
        player.combo += 1;
        if (player.combo >= COMBO) {
          player.combo = 0;
          say({ kind: "combo", healed: this.heal(who) });
        }
      } else if (met === "spin") {
        say({ kind: "spinHit", gone: hit(alien, 1, this.clock) });
      } else if (met === "bump" && this.#bumped(player, who, alien.x + ALIEN_W / 2, say)) {
        out = true;
        break;
      }
    }
    // PG3: the boss. Landed on, it bounces the astronaut off its shield, or takes a hit once the shield is down; touched
    // any other way, it bumps (the star shield and the mega suit just bounce off it).
    const boss = this.boss;
    const metBoss = out || boss === null ? null : touchBoss(hero, feetBefore, boss, this.clock);
    if (boss !== null && metBoss === "stomp") {
      const struck = hitBoss(boss, this.clock);
      hero.poundFrom = null;
      hero.vy = -Math.sqrt(2 * this.#feel.gravity * (struck ? HIT_BOUNCE : SHIELD_BOUNCE));
      hero.onGround = false;
      if (struck) say(beaten(boss) ? { kind: "bossBeaten" } : { kind: "bossHit", left: boss.hits });
      else say({ kind: shieldUp(boss) ? "bossShield" : "bossBounce" });
    } else if (boss !== null && metBoss === "bump") {
      if (mega) {
        bump(hero, boss.x + boss.w / 2, this.clock);
        say({ kind: "bossBounce" });
      } else this.#bumped(player, who, boss.x + boss.w / 2, say);
    }
    // PG6: a falling icicle smashes on whoever it lands on, and bumps them (not the mega suit or the star shield).
    for (const ic of this.icicles) {
      if (out || ic.mode !== "fall" || !overlap(hero, icicleBox(ic))) continue;
      smash(ic, this.clock);
      say({ kind: "icicleSmashed" });
      if (!mega && this.clock >= hero.bumpedUntil) out = this.#bumped(player, who, ic.cell.col + 0.5, say);
    }
    // PG7: an erupting geyser throws whoever stands on or over it high up (once each eruption: it is going up).
    this.level.geysers.forEach((cell, i) => {
      if (out || hero.gravity !== 1 || geyserPhase(i, this.clock) !== "erupt" || !overGeyser(hero, cell) || hero.vy < 0) return;
      hero.vy = -Math.sqrt(2 * this.#feel.gravity * GEYSER_HEIGHT);
      hero.onGround = false;
      hero.poundFrom = null;
      hero.doubled = false;
      say({ kind: "geyser" });
    });

    // A capsule touched gives its power-up (whoever touches it first, while two play); a protection is held on top.
    for (const c of this.capsules) {
      if (!touchesCapsule(hero, c)) continue;
      c.taken = true;
      if (isProtection(c.kind)) {
        this.#guard(player, c.kind, say);
        continue;
      }
      this.#drop(player);
      player.power = c.kind;
      say({ kind: "powerUp", power: c.kind });
    }
    this.#buddy(player, say);

    // The alien the tractor beam holds goes where the astronaut goes, just over its head.
    const lifted = player.lifting === null ? undefined : this.aliens[player.lifting];
    if (lifted !== undefined) {
      const ease = Math.min(1, LIFT_EASE * STEP);
      lifted.x += (hero.x + hero.w / 2 - ALIEN_W / 2 - lifted.x) * ease;
      lifted.y += (hero.y - ALIEN_H - LIFT_GAP - lifted.y) * ease;
    }

    for (const bubble of this.bubbles) {
      if (!bubbleHere(bubble, this.clock) || !touchesBubble({ x: hero.x, y: hero.y, w: hero.w, h: hero.h }, bubble)) continue;
      bubble.awayUntil = this.clock + BUBBLE_BACK_MS;
      say({ kind: "bubble", healed: this.heal(who) });
    }
  }

  /** A tap of the sprint button (a new press) fires the power-up held (PG4A): a shot, if fewer than its most are out;
   *  the tractor beam lifts the nearest alien ahead, or throws the one it holds. */
  #firePower(player: Player, who: PlayerIndex, moves: Moves, say: (e: WorldEvent) => void): void {
    const pressed = moves.sprint === true;
    const fresh = pressed && !player.fireWas;
    player.fireWas = pressed;
    const power = player.power;
    if (!fresh || power === null || this.clock < player.hero.bumpedUntil) return;
    if (power === "dash") {
      // The comet dash (PG4B): straight ahead, through aliens and cracked rocks; once a second.
      if (!dash(player.hero, this.clock)) return;
      player.rammed.clear();
      say({ kind: "dashed" });
      return;
    }
    if (power === "gravity") {
      // The gravity boots (PG4B): over, for a while; tapped again, back.
      const over = player.hero.gravity === 1;
      flip(player.hero, over ? -1 : 1);
      player.flipUntil = over ? this.clock + FLIP_MS : 0;
      say({ kind: over ? "flipped" : "righted" });
      return;
    }
    if (!isBlaster(power)) return;
    if (power === "tractor") {
      if (player.lifting === null) {
        const target = tractorTarget(player.hero, this.aliens, (i) => this.#canLift(i));
        if (target !== null) this.#lift(player, target, say);
        return;
      }
      const alien = this.aliens[player.lifting];
      player.lifting = null;
      if (alien === undefined) return;
      // Thrown down and ahead: it flies at the astronaut's middle, through the aliens walking there.
      this.shots.push(fire("tractor", player.hero, who, this.#nextId++, this.clock, this.aliens.indexOf(alien)));
      whoosh(alien, this.clock);
      say({ kind: "fired", power });
      return;
    }
    const out = this.shots.filter((s) => !s.gone && s.owner === who && s.kind === power).length;
    if (out >= MAX_OUT[power]) return;
    this.shots.push(fire(power, player.hero, who, this.#nextId++, this.clock));
    say({ kind: "fired", power });
  }

  #canLift(index: number): boolean {
    const alien = this.aliens[index];
    return alien !== undefined && free(alien, this.clock);
  }

  #lift(player: Player, index: number, say: (e: WorldEvent) => void): void {
    const alien = this.aliens[index];
    if (alien === undefined) return;
    alien.heldBy = this.players.indexOf(player);
    alien.hurtUntil = 0;
    player.lifting = index;
    say({ kind: "lifted" });
  }

  /** Pointing at an alien with the remote and pressing B (or clicking it) with the tractor beam (PG4A): it is lifted, if
   *  it is walking about and near enough. True if it was. */
  lift(index: number, who: PlayerIndex = 0): WorldEvent[] {
    const player = this.players[who];
    const alien = this.aliens[index];
    if (this.still || player === undefined || alien === undefined || player.power !== "tractor" || player.lifting !== null || !this.#canLift(index)) return [];
    const hero = player.hero;
    if (Math.hypot(alien.x + ALIEN_W / 2 - (hero.x + hero.w / 2), alien.y + ALIEN_H / 2 - (hero.y + hero.h / 2)) > GRAB_RANGE) return [];
    const events: WorldEvent[] = [];
    this.#lift(player, index, (e) => events.push(whose(e, who)));
    return events;
  }

  /** Whether the tractor beam could lift this alien for this astronaut now (the scene rings it when pointed at). */
  canLift(index: number, who: PlayerIndex = 0): boolean {
    const player = this.players[who];
    const alien = this.aliens[index];
    if (this.still || player === undefined || alien === undefined || player.power !== "tractor" || player.lifting !== null || !this.#canLift(index)) return false;
    const hero = player.hero;
    return Math.hypot(alien.x + ALIEN_W / 2 - (hero.x + hero.w / 2), alien.y + ALIEN_H / 2 - (hero.y + hero.h / 2)) <= GRAB_RANGE;
  }

  /** What the power-up held makes the astronaut wear (PG4B), each step: its gear, which way gravity pulls, and its size
   *  (growing waits until there is room). The mega suit's time starts once grown, and when it is up the suit goes;
   *  gravity comes back the right way up when its time is up. */
  #wear(player: Player, say: (e: WorldEvent) => void): void {
    const hero = player.hero;
    const power = player.power;
    if (player.megaUntil > 0 && power === "mega" && this.clock >= player.megaUntil) {
      player.power = null;
      player.megaUntil = 0;
      say({ kind: "wornOff", power: "mega" });
    }
    const now = player.power;
    hero.gear = isMover(now) ? now : null;
    if (now !== "mega") player.megaUntil = 0;
    if (hero.gravity === -1 && (now !== "gravity" || this.clock >= player.flipUntil)) {
      flip(hero, 1);
      if (now === "gravity") say({ kind: "righted" });
    }
    const size = now === "shrink" ? SMALL : now === "mega" ? MEGA : 1;
    if (resize(hero, size, this.level) && now === "mega" && player.megaUntil === 0) player.megaUntil = this.clock + MEGA_MS;
  }

  /** The moon boots landed from a jump (PG4B): every alien standing near enough takes a hit. Says how many. */
  #shockwave(hero: Hero): number {
    const mid = hero.x + hero.w / 2;
    const feet = hero.y + hero.h;
    let hits = 0;
    for (const alien of this.aliens) {
      if (!free(alien, this.clock)) continue;
      const near = alien.x < mid + SHOCK_REACH && alien.x + ALIEN_W > mid - SHOCK_REACH;
      if (!near || Math.abs(alien.y + ALIEN_H - feet) > SHOCK_UP) continue;
      hit(alien, 1, this.clock);
      hits += 1;
    }
    return hits;
  }

  /** A comet dash breaks the cracked rocks just ahead of it (PG4B), before it moves. */
  #breakAhead(hero: Hero, say: (e: WorldEvent) => void): void {
    const reach = DASH_SPEED * STEP + 0.05;
    const from = hero.facing > 0 ? hero.x + hero.w : hero.x - reach;
    const cells: Cell[] = [];
    for (let col = Math.floor(from); col <= Math.floor(from + reach); col += 1) {
      for (let row = Math.floor(hero.y + 1e-6); row <= Math.floor(hero.y + hero.h - 1e-6); row += 1) {
        if (this.level.rows[row]?.[col] === "o" && breakableAt(this.level, col, row)) cells.push({ col, row });
      }
    }
    if (cells.length === 0) return;
    this.level = breakCells(this.level, cells);
    say({ kind: "broke", cells });
  }

  /** An astronaut's middle in a secret room not yet found (PG4B): it shows itself. */
  #findSecret(hero: Hero, say: (e: WorldEvent) => void): void {
    const here = key(Math.floor(hero.x + hero.w / 2), Math.floor(hero.y + hero.h / 2));
    const index = this.level.secrets.findIndex((room, i) => !this.secretsFound[i] && room.has(here));
    if (index < 0) return;
    this.secretsFound[index] = true;
    say({ kind: "secret", index });
  }

  /** A protection taken (PG4C): it replaces the one held. */
  #guard(player: Player, guard: ProtectionKind, say: (e: WorldEvent) => void): void {
    player.guard = guard;
    player.guardUntil = this.clock + GUARD_MS[guard];
    player.buddyNext = this.clock;
    player.buddyZap = null;
    say({ kind: "guardUp", guard });
  }

  /** The protection goes: worn off, popped by a bump, or with no hearts left. */
  #unguard(player: Player, say: (e: WorldEvent) => void): void {
    const guard = player.guard;
    if (guard === null) return;
    player.guard = null;
    player.guardUntil = 0;
    player.hero.fast = false;
    say({ kind: "guardGone", guard });
  }

  /** The satellite buddy (PG4C) zaps the nearest alien near enough, once each BUDDY_MS. */
  #buddy(player: Player, say: (e: WorldEvent) => void): void {
    if (player.guard !== "buddy" || this.clock < player.buddyNext) return;
    const hero = player.hero;
    const mx = hero.x + hero.w / 2;
    const my = hero.y + hero.h / 2;
    let best: Alien | null = null;
    let nearest = BUDDY_REACH;
    for (const alien of this.aliens) {
      if (!free(alien, this.clock)) continue;
      const d = Math.hypot(alien.x + ALIEN_W / 2 - mx, alien.y + ALIEN_H / 2 - my);
      if (d <= nearest) {
        nearest = d;
        best = alien;
      }
    }
    if (best === null) return;
    player.buddyZap = { x: best.x + ALIEN_W / 2, y: best.y + ALIEN_H / 2, at: this.clock };
    player.buddyNext = this.clock + BUDDY_MS;
    say({ kind: "buddyZap", gone: hit(best, 1, this.clock) });
  }

  /** A bump, from an alien or the boss (`fromX`: where from, to be knocked away): the bubble helmet takes it (PG4C),
   *  else the power-up held (PG4A), else a heart. True when that was the last heart: back to the beacon. */
  #bumped(player: Player, who: PlayerIndex, fromX: number, say: (e: WorldEvent) => void): boolean {
    bump(player.hero, fromX, this.clock);
    if (player.guard === "helmet") {
      this.#unguard(player, say);
      return false;
    }
    const power = player.power;
    if (power !== null) {
      this.#losePower(player);
      say({ kind: "powerLost", power });
      return false;
    }
    player.hearts -= 1;
    say({ kind: "bump" });
    if (player.hearts > 0) return false;
    this.#losePower(player);
    if (player.guard !== null) this.#unguard(player, say);
    this.#backToBeacon(player, who);
    say({ kind: "outOfHearts" });
    return true;
  }

  /** The power-up goes (a bump, or no hearts left), and any alien it held up goes back to its portal. */
  #losePower(player: Player): void {
    this.#drop(player);
    player.power = null;
    player.megaUntil = 0;
  }

  /** An alien held up by the tractor beam is let go: back to its portal. */
  #drop(player: Player): void {
    const alien = player.lifting === null ? undefined : this.aliens[player.lifting];
    if (alien !== undefined) whoosh(alien, this.clock);
    player.lifting = null;
  }

  /** A full supply pod at `cell` pops out its capsule, sliding off the way `hero` faces, and goes dark. */
  #openPod(cell: Cell, hero: Hero, say: (e: WorldEvent) => void): void {
    if (!podAt(this.level, cell.col, cell.row)) return;
    const index = this.pods.findIndex((p) => p.full && p.cell.col === cell.col && p.cell.row === cell.row);
    const pod = this.pods[index];
    if (pod === undefined) return;
    pod.full = false;
    const y = cell.row - 0.5;
    this.capsules.push({ id: this.#nextId++, kind: pod.kind, x: cell.col + 0.5, y, vx: hero.facing * CAPSULE_SLIDE, vy: -CAPSULE_POP, fromY: y, taken: false });
    say({ kind: "pod", index });
  }

  /** A right answer at a crystal (PG4A): a capsule pops up over the astronaut's head, every power-up in turn (PG4B adds
   *  the moving ones after the blasters). Returns which. */
  /** PG4C: what `give` did, told at the next step (the screen shows it then). */
  #told: WorldEvent[] = [];

  dropPower(who: PlayerIndex = 0): PowerKind | null {
    const player = this.players[who];
    if (player === undefined) return null;
    const kind = POWERS[this.#nextDrop % POWERS.length] as PowerKind;
    this.#nextDrop += 1;
    const hero = player.hero;
    const y = hero.y - 0.4;
    this.capsules.push({ id: this.#nextId++, kind, x: hero.x + hero.w / 2, y, vx: 0, vy: -CAPSULE_POP, fromY: y, taken: false });
    return kind;
  }

  /** The shots fly; what they meet is hit, frozen, caught or broken. */
  #stepShots(events: WorldEvent[]): void {
    for (const shot of this.shots) {
      const broke = stepShot(shot, STEP, this.clock, this.level, this.players[shot.owner]?.hero);
      if (broke.length > 0) {
        this.level = breakCells(this.level, broke);
        events.push(whose({ kind: "broke", cells: broke }, shot.owner));
      }
      if (shot.gone) continue;
      for (const [i, alien] of this.aliens.entries()) {
        if (shot.gone || i === shot.alien || shot.hit.has(i) || !free(alien, this.clock) || !overlapsAlien(shot, alien)) continue;
        let gone = false;
        if (shot.kind === "frost") alien.frozenUntil = this.clock + FROZEN_MS;
        else if (shot.kind === "bubble") alien.caughtFrom = this.clock;
        else gone = hit(alien, SHOT_DAMAGE[shot.kind], this.clock);
        if (shot.kind === "plasma" || shot.kind === "frost" || shot.kind === "bubble") shot.gone = true;
        else shot.hit.add(i);
        events.push(whose({ kind: "zapped", power: shot.kind, gone }, shot.owner));
      }
    }
    this.shots = this.shots.filter((s) => !s.gone);
  }

  #stepCapsules(events: WorldEvent[]): void {
    for (const c of this.capsules) stepCapsule(c, STEP, this.level);
    this.capsules = this.capsules.filter((c) => !c.taken);
    void events;
  }

  /** Where an astronaut comes back to after a fall or with no hearts left: beside the other, where it last stood, while
   *  two are playing; else the last beacon lit (or the start). */
  #safeFor(who: PlayerIndex): { x: number; y: number } {
    const other = this.players[who === 0 ? 1 : 0];
    return other?.stood ?? this.#checkpoint;
  }

  /** One left more than SPREAD tiles behind the other floats up beside it, once the other stands somewhere. */
  #keepTogether(events: WorldEvent[]): void {
    if (!this.twoPlayers) return;
    const [a, b] = this.players as [Player, Player];
    if (Math.abs(a.hero.x - b.hero.x) <= SPREAD) return;
    const behind = a.hero.x < b.hero.x ? 0 : 1;
    const ahead = this.#player(behind === 0 ? 1 : 0);
    if (ahead.stood === null || !ahead.hero.onGround) return;
    const player = this.#player(behind);
    standAt(player.hero, ahead.stood);
    Object.assign(player.hero, { vx: 0, vy: 0, poundFrom: null, riding: null, doubled: false });
    player.timing.reset();
    player.returnedAt = this.clock;
    events.push(whose({ kind: "carried" }, behind as PlayerIndex));
  }

  /** Pointing at a crystal and pressing B (PG2B): it is pulled in by a beam if it is near enough, then asks. True if it
   *  started. */
  grab(index: number, who: PlayerIndex = 0): boolean {
    if (!this.canGrab(index, who)) return false;
    this.pulling = { index, from: this.clock, player: who };
    return true;
  }

  /** The crystal could be pulled in now by this astronaut: there, not taken, near enough, and none on its way already. */
  canGrab(index: number, who: PlayerIndex = 0): boolean {
    const cell = this.level.crystals[index];
    const player = this.players[who];
    if (this.still || this.pulling !== null || player === undefined || cell === undefined || this.crystalsTaken[index] === true) return false;
    const hero = player.hero;
    return Math.hypot(cell.col + 0.5 - (hero.x + hero.w / 2), cell.row + 0.5 - (hero.y + hero.h / 2)) <= GRAB_RANGE;
  }

  /** Where a crystal is now, in tiles (its middle): where it floats, or on its way in. */
  crystalAt(index: number): { x: number; y: number } | null {
    const cell = this.level.crystals[index];
    if (cell === undefined) return null;
    const home = { x: cell.col + 0.5, y: cell.row + 0.5 };
    const pulled = this.pulling;
    const holder = this.players.find((p) => p.held === index);
    if (holder === undefined && (pulled === null || pulled.index !== index)) return home;
    const t = holder !== undefined || pulled === null ? 1 : Math.min(1, (this.clock - pulled.from) / GRAB_MS);
    const ease = t * t * (3 - 2 * t);
    const hero = (holder ?? this.players[pulled?.player ?? 0] ?? this.#player(0)).hero;
    return { x: home.x + (hero.x + hero.w / 2 - home.x) * ease, y: home.y + (hero.y + hero.h / 2 - 0.4 - home.y) * ease };
  }

  /** A zoom down landed on crumbly floor or a cracked rock: it breaks (crumbly floor along its run), and the astronaut
   *  drops on through. */
  #breakUnder(hero: Hero, say: (e: WorldEvent) => void): void {
    const row = Math.round(hero.y + hero.h);
    const cells: Cell[] = [];
    for (let col = Math.floor(hero.x); col <= Math.floor(hero.x + hero.w - 1e-6); col += 1) {
      if (!breakableAt(this.level, col, row)) continue;
      cells.push({ col, row });
      const ch = this.level.rows[row]?.[col];
      if (ch !== "%") continue;
      for (const way of [-1, 1]) {
        for (let c = col + way; this.level.rows[row]?.[c] === "%" && breakableAt(this.level, c, row); c += way) cells.push({ col: c, row });
      }
    }
    if (cells.length === 0) return;
    const unique = [...new Map(cells.map((c) => [`${c.col},${c.row}`, c])).values()];
    this.level = breakCells(this.level, unique);
    hero.onGround = false;
    hero.poundFrom = this.clock - POUND_HANG_MS;
    say({ kind: "broke", cells: unique });
  }

  /** A spin reaches a cracked rock beside the astronaut: it breaks (the mega suit's touch too, PG4B, from nearer). */
  #breakBeside(hero: Hero, say: (e: WorldEvent) => void, reach = SPIN_REACH): void {
    const cells: Cell[] = [];
    for (let col = Math.floor(hero.x - reach); col <= Math.floor(hero.x + hero.w + reach); col += 1) {
      for (let row = Math.floor(hero.y + 1e-6); row <= Math.floor(hero.y + hero.h - 1e-6); row += 1) {
        if (this.level.rows[row]?.[col] === "o" && breakableAt(this.level, col, row)) cells.push({ col, row });
      }
    }
    if (cells.length === 0) return;
    this.level = breakCells(this.level, cells);
    say({ kind: "broke", cells });
  }

  /** Solid ground where the astronaut's box would be at (x, y). */
  #wallAt(hero: Hero, x: number, y: number): boolean {
    for (let col = Math.floor(x); col <= Math.floor(x + hero.w - 1e-6); col += 1) {
      for (let row = Math.floor(y + 1e-6); row <= Math.floor(y + hero.h - 1e-6); row += 1) if (blocks(this.level, col, row, hero.w)) return true;
    }
    return false;
  }

  /** A right answer (or a combo, a bubble): a heart back for that astronaut, up to three. True if one came back. */
  heal(who: PlayerIndex = 0): boolean {
    const player = this.players[who];
    if (player === undefined || player.hearts >= HEARTS) return false;
    player.hearts += 1;
    return true;
  }

  /** No hearts left: back to the last beacon lit (or the start; beside the other while two play), standing, with
   *  every heart back. */
  #backToBeacon(player: Player, who: PlayerIndex): void {
    const hero = player.hero;
    standAt(hero, this.#safeFor(who));
    hero.vx = 0;
    hero.vy = 0;
    hero.poundFrom = null;
    hero.doubled = false;
    hero.riding = null;
    player.timing.reset();
    player.hearts = HEARTS;
    player.returnedAt = this.clock;
  }

  /** The gate's question is over (whatever the answer): it opens, and the level goes on. */
  openGate(index: number): void {
    const gate = this.level.gates[index];
    if (gate === undefined || this.gatesOpen[index]) return;
    this.gatesOpen[index] = true;
    this.level = openGate(this.level, gate);
    if (this.waiting?.kind === "gate" && this.waiting.index === index) this.waiting = null;
  }

  /** The crystal's question is over (or there was none): it pops, and the level goes on. */
  takeCrystal(index: number): void {
    if (index < 0 || index >= this.crystalsTaken.length) return;
    this.crystalsTaken[index] = true;
    for (const p of this.players) if (p.held === index) p.held = null;
    if (this.waiting?.kind === "crystal" && this.waiting.index === index) this.waiting = null;
  }

  /** The gates still closed. */
  get gatesLeft(): number {
    return this.gatesOpen.filter((open) => !open).length;
  }

  /** The tests' hook (scope §9: "a test hook moves the astronaut to the next gate"): puts the astronaut against the
   *  next closed gate, or at the end when every gate is open, so the next step touches it. Player 2 comes too. */
  skipAhead(): void {
    if (this.still) return;
    const next = this.level.gates.findIndex((_, i) => !this.gatesOpen[i]);
    const target = next >= 0 ? this.level.gates[next] : this.level.end;
    if (target === undefined || target === null) return;
    this.players.forEach(({ hero, timing }, i) => {
      hero.x = (next >= 0 ? target.col - hero.w : target.col + (1 - hero.w) / 2) - i * 1.2;
      hero.y = target.row + 1 - hero.h;
      hero.vx = next >= 0 && i === 0 ? 1 : 0;
      hero.vy = 0;
      hero.onGround = true;
      hero.riding = null;
      timing.reset();
    });
  }

  /** The tests' hook (PG2A): puts the astronaut on the ground beside the nearest alien before the next closed gate
   *  (on whichever side has ground), facing it, and says which way to run to bump it; null if there is none. */
  besideAlien(): "left" | "right" | null {
    if (this.still) return null;
    const hero = this.hero;
    const gate = this.level.gates.find((_, i) => !this.gatesOpen[i]);
    const before = this.aliens
      .filter((a) => free(a, this.clock) && (gate === undefined || a.x < gate.col - 1.5))
      .sort((a, b) => Math.abs(a.x - hero.x) - Math.abs(b.x - hero.x));
    for (const alien of before) {
      const feet = Math.round(alien.y + ALIEN_H);
      const ground = (x: number) => standable(this.level, Math.floor(x), feet) && standable(this.level, Math.floor(x + hero.w - 0.01), feet);
      const sides = [
        { x: alien.x - hero.w - 0.4, way: "right" as const },
        { x: alien.x + ALIEN_W + 0.4, way: "left" as const },
      ];
      const side = sides.find((s) => ground(s.x) && !touchesGate({ ...hero, x: s.x, y: feet - hero.h }, gate ?? { col: -9, row: 0 }));
      if (side === undefined) continue;
      hero.x = side.x;
      hero.y = feet - hero.h;
      hero.vx = 0;
      hero.vy = 0;
      hero.onGround = true;
      hero.facing = side.way === "right" ? 1 : -1;
      hero.poundFrom = null;
      this.#player(0).timing.reset();
      return side.way;
    }
    return null;
  }

  /** The tests' hook (PG2B): puts the astronaut standing a few tiles from the first crystal not yet taken (gates or
   *  not, as skipAhead skips the running), near enough to pull it in but not touching it, and says which crystal; null
   *  if there is none. */
  nearCrystal(): number | null {
    if (this.still) return null;
    const hero = this.hero;
    const index = this.crystalsTaken.findIndex((taken) => !taken);
    const crystal = this.level.crystals[index];
    if (crystal === undefined) return null;
    for (const dc of [-3, 3, -4, 4, -5, 5, -2, 2]) {
      for (let row = Math.max(0, crystal.row - 2); row < Math.min(this.level.height, crystal.row + 6); row += 1) {
        const col = crystal.col + dc;
        if (!standsAt(this.level, col, row) || this.level.gates.some((g) => g.col === col)) continue;
        const at = heroAt(col, row);
        const far = Math.hypot(crystal.col + 0.5 - (at.x + HERO_W / 2), crystal.row + 0.5 - (at.y + HERO_H / 2));
        if (far > GRAB_RANGE - 1 || touchesCrystal(at, crystal)) continue;
        standAt(hero, at);
        hero.vx = 0;
        hero.vy = 0;
        hero.onGround = true;
        hero.poundFrom = null;
        this.#player(0).timing.reset();
        return index;
      }
    }
    return null;
  }

  /** The tests' hook (PG4A): stands player 1 under the next full supply pod (on the ground two cells below it), still;
   *  says which pod, or null. */
  underPod(): number | null {
    if (this.still) return null;
    const index = this.pods.findIndex((p) => p.full && standsAt(this.level, p.cell.col, p.cell.row + 2));
    const pod = this.pods[index];
    if (pod === undefined) return null;
    this.placeAt(pod.cell.col, pod.cell.row + 2);
    return index;
  }

  /** The tests' hook (PG4B): stands player 1 just before the first tunnel's mouth (the cell left of it), still; says
   *  the tunnel's first column, or null if the level has none. */
  nearTunnel(): number | null {
    if (this.still) return null;
    for (const [row, line] of this.level.rows.entries()) {
      const col = line.indexOf("t");
      if (col > 0 && standsAt(this.level, col - 1, row)) {
        this.placeAt(col - 1, row);
        this.hero.facing = 1;
        return col;
      }
    }
    return null;
  }

  /** The tests' hook (PG4A): gives an astronaut a power-up (PG4C: a protection is held on top; null takes the
   *  power-up, not the protection). */
  give(power: PowerKind | null, who: PlayerIndex = 0): void {
    const player = this.#player(who);
    if (isProtection(power)) {
      this.#guard(player, power, (e) => this.#told.push(who === 1 ? { ...e, player: 1 } : e));
      return;
    }
    this.#drop(player);
    player.power = power;
  }

  /** The tests' hook (PG3): stands player 1 by the shield crystal showing (false: none shows): beside it, facing it,
   *  where it is at standing height, else on the ground under it, for a jump to reach it. */
  toShield(): boolean {
    const c = this.shieldCrystal;
    if (c === null) return false;
    const { col, row } = c.cell;
    if (standsAt(this.level, col - 1, row)) this.placeAt(col - 1, row);
    else {
      let under = row + 1;
      while (under < this.level.height && !standsAt(this.level, col, under)) under += 1;
      this.placeAt(col, under);
    }
    this.hero.facing = 1;
    return true;
  }

  /** The tests' hook (PG3): player 1 a little above the boss's head, falling onto it. */
  overBoss(): void {
    const boss = this.boss;
    if (boss === null) return;
    const hero = this.hero;
    hero.x = boss.x + boss.w / 2 - hero.w / 2;
    hero.y = boss.y - hero.h - 0.8;
    hero.vx = 0;
    hero.vy = 0;
    hero.onGround = false;
    hero.riding = null;
  }

  /** The tests' hook (PG2B): stands an astronaut in a cell, still. */
  placeAt(col: number, row: number, who: PlayerIndex = 0): void {
    const at = heroAt(col, row);
    const player = this.#player(who);
    standAt(player.hero, at);
    Object.assign(player.hero, { vx: 0, vy: 0, poundFrom: null, riding: null });
    player.timing.reset();
  }

  #lastLit(): number {
    let last = -1;
    this.level.beacons.forEach((beacon, index) => {
      if (this.beaconsLit[index] && (last < 0 || beacon.col > (this.level.beacons[last]?.col ?? 0))) last = index;
    });
    return last;
  }
}

/** A frozen alien's top, to stand on. */
function iceOf(alien: Alien): Surface {
  return { x: alien.x - 0.05, y: alien.y, w: ALIEN_W + 0.1 };
}

/** An event as player `who`'s: player 2's say so; player 1's say nothing (as before PG4). */
function whose(e: WorldEvent, who: PlayerIndex): WorldEvent {
  return who === 0 ? e : { ...e, player: who };
}

/** Against a closed gate's left side, or inside its column, at any height (a gate is only met from the left, and
 *  goes up to the sky: PG2A). */
export function touchesGate(hero: Hero, gate: Cell): boolean {
  return hero.x + hero.w >= gate.col - 0.02 && hero.x < gate.col + 1 && hero.y < gate.row + 1;
}

export function touchesCrystal(hero: Hero, crystal: Cell): boolean {
  const cx = crystal.col + 0.5;
  const cy = crystal.row + 0.5;
  return hero.x - CRYSTAL_REACH < cx && hero.x + hero.w + CRYSTAL_REACH > cx && hero.y - CRYSTAL_REACH < cy && hero.y + hero.h + CRYSTAL_REACH > cy;
}

/** At the airlock: the astronaut's middle past the end cell's left part, at any height (a jump over it still ends the
 *  level). */
export function touchesEnd(hero: Hero, end: Cell): boolean {
  return hero.x + hero.w / 2 >= end.col + 0.3;
}

/** Two boxes (x, y, w, h in tiles) overlap. */
function overlap(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
