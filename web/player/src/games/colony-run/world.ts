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
import { ALIEN_H, ALIEN_W, type Alien, alienAt, hit, isHere, SPIN_REACH, stepAlien, touch } from "./aliens";
import { DEFAULT_FEEL, type Feel } from "./feel";
import { bump, type Hero, HERO_H, HERO_W, heroAt, JumpTiming, type Moves, POUND_HANG_MS, pounding, spinning, stepHero } from "./hero";
import { breakableAt, breakCells, type Cell, type Level, openGate, solidAt, standable } from "./level";
import { type Bubble, bubbleAt, bubbleHere, BUBBLE_BACK_MS, type Platform, platformAt, stepPlatform, surfaceOf, touchesBubble } from "./pieces";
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

export type WorldEvent =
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
        | "end";
    }
  /** PG2B: crumbly floor or a rock broken (`cells`); a combo or a bubble (`healed`: a heart came back); a crystal
   *  pulled in by pointing (`index`). */
  | { readonly kind: "broke"; readonly cells: readonly Cell[] }
  | { readonly kind: "combo" | "bubble"; readonly healed: boolean }
  | { readonly kind: "grab"; readonly index: number }
  /** An alien hit by a jump on top, a spin or a zoom down; `gone`: it whooshed back to its portal. */
  | { readonly kind: "stomp" | "spinHit"; readonly gone: boolean }
  | { readonly kind: "beacon" | "gate" | "crystal"; readonly index: number };

/** What the level is waiting for: the question at a gate or a crystal. */
export type Waiting = { readonly kind: "gate" | "crystal"; readonly index: number } | null;

export class World {
  level: Level;
  readonly hero: Hero;
  readonly aliens: Alien[];
  readonly gatesOpen: boolean[];
  readonly crystalsTaken: boolean[];
  readonly beaconsLit: boolean[];
  /** The level's clock (ms). */
  clock = 0;
  waiting: Waiting = null;
  ended = false;
  hearts = HEARTS;
  /** The fastest the astronaut has run since the tests' hook last asked (tiles a second): a sprint shows here. */
  topSpeed = 0;
  /** When the astronaut last came back from a fall (the clock), for the scene to float it in. */
  returnedAt = Number.NEGATIVE_INFINITY;
  /** PG2B: the moving and falling walkways, the oxygen bubbles, the aliens jumped on since last on the ground, the last
   *  bounce pad used (for the scene) and the crystal being pulled in. */
  readonly platforms: Platform[];
  readonly bubbles: Bubble[];
  combo = 0;
  lastBounce: { col: number; row: number; at: number } | null = null;
  pulling: { index: number; from: number } | null = null;
  /** The crystal pulled in, held by the astronaut while its question is open. */
  #held: number | null = null;
  readonly #timing = new JumpTiming();
  #checkpoint: { x: number; y: number };
  readonly #feel: Feel;

  constructor(level: Level, feel: Feel = DEFAULT_FEEL) {
    this.level = level;
    this.#feel = feel;
    this.hero = heroAt(level.start.col, level.start.row);
    this.#checkpoint = { x: this.hero.x, y: this.hero.y };
    this.aliens = level.aliens.map(alienAt);
    this.gatesOpen = level.gates.map(() => false);
    this.crystalsTaken = level.crystals.map(() => false);
    this.beaconsLit = level.beacons.map(() => false);
    this.platforms = level.platforms.map(platformAt);
    this.bubbles = level.bubbles.map(bubbleAt);
  }

  /** Stopped for a question or at the end. */
  get still(): boolean {
    return this.waiting !== null || this.ended;
  }

  /** One step of STEP seconds, with the player's moves. Nothing moves while a question is open. */
  step(moves: Moves): WorldEvent[] {
    if (this.still) return [];
    const events: WorldEvent[] = [];
    this.clock += STEP * 1000;
    for (const alien of this.aliens) stepAlien(alien, STEP, this.clock, this.level);

    const hero = this.hero;
    // The walkways move first, carrying the astronaut standing on one (not into a wall).
    this.platforms.forEach((p, i) => {
      stepPlatform(p, STEP, this.clock, hero.riding === i, this.level.height);
      if (hero.riding !== i) return;
      if (!this.#wallAt(hero.x + p.dx, hero.y)) hero.x += p.dx;
      hero.y += p.dy;
    });
    const feetBefore = hero.y + HERO_H;
    hero.safe = { ...this.#checkpoint };
    const e = stepHero(hero, moves, STEP, this.clock, this.level, this.#feel, this.#timing, this.platforms.map(surfaceOf));
    hero.safe = { ...this.#checkpoint };
    this.topSpeed = Math.max(this.topSpeed, Math.abs(hero.vx));
    if (e.jumped) events.push({ kind: "jumped" });
    if (e.doubled) events.push({ kind: "doubleJumped" });
    if (e.spun) events.push({ kind: "spun" });
    if (e.pound) events.push({ kind: "pound" });
    if (e.pounded) events.push({ kind: "pounded" });
    if (e.landed) events.push({ kind: "landed" });
    if (e.bounced) {
      this.lastBounce = { col: Math.floor(hero.x + HERO_W / 2), row: Math.round(hero.y + HERO_H) - 1, at: this.clock };
      events.push({ kind: "bounced" });
    }
    if (e.pounded) this.#breakUnder(events);
    if (spinning(hero, this.clock)) this.#breakBeside(events);
    if (hero.onGround) this.combo = 0;
    if (e.fellBack) {
      this.returnedAt = this.clock;
      events.push({ kind: "fellBack" });
    }

    for (const alien of this.aliens) {
      const met = touch(hero, feetBefore, alien, this.clock);
      if (met === "stomp") {
        const zoomed = pounding(hero);
        const gone = hit(alien, zoomed ? POUND_DAMAGE : 1, this.clock);
        hero.poundFrom = null;
        hero.vy = -Math.sqrt(2 * this.#feel.gravity * (moves.jump ? BOUNCE_HELD : BOUNCE));
        events.push({ kind: "stomp", gone });
        this.combo += 1;
        if (this.combo >= COMBO) {
          this.combo = 0;
          events.push({ kind: "combo", healed: this.heal() });
        }
      } else if (met === "spin") {
        events.push({ kind: "spinHit", gone: hit(alien, 1, this.clock) });
      } else if (met === "bump") {
        bump(hero, alien.x + ALIEN_W / 2, this.clock);
        this.hearts -= 1;
        events.push({ kind: "bump" });
        if (this.hearts <= 0) {
          this.#backToBeacon();
          events.push({ kind: "outOfHearts" });
          break;
        }
      }
    }

    for (const bubble of this.bubbles) {
      if (!bubbleHere(bubble, this.clock) || !touchesBubble({ x: hero.x, y: hero.y, w: HERO_W, h: HERO_H }, bubble)) continue;
      bubble.awayUntil = this.clock + BUBBLE_BACK_MS;
      events.push({ kind: "bubble", healed: this.heal() });
    }

    const middle = hero.x + HERO_W / 2;
    this.level.beacons.forEach((beacon, index) => {
      if (this.beaconsLit[index] || middle < beacon.col + 0.5) return;
      // Passed (at any height): the beacon lights, and a fall comes back here, standing beside it.
      this.beaconsLit[index] = true;
      const back = heroAt(beacon.col, beacon.row);
      if (index === this.#lastLit()) this.#checkpoint = { x: back.x, y: back.y };
      events.push({ kind: "beacon", index });
    });

    const gate = this.level.gates.findIndex((g, i) => !this.gatesOpen[i] && touchesGate(hero, g));
    if (gate >= 0) {
      this.waiting = { kind: "gate", index: gate };
      hero.vx = 0;
      events.push({ kind: "gate", index: gate });
      return events;
    }
    // A crystal being pulled in asks once it arrives; one touched asks at once.
    const pulled = this.pulling;
    if (pulled !== null && this.clock - pulled.from >= GRAB_MS) {
      this.pulling = null;
      this.#held = pulled.index;
      this.waiting = { kind: "crystal", index: pulled.index };
      events.push({ kind: "crystal", index: pulled.index });
      return events;
    }
    const crystal = this.level.crystals.findIndex((c, i) => !this.crystalsTaken[i] && pulled?.index !== i && touchesCrystal(hero, c));
    if (crystal >= 0) {
      this.waiting = { kind: "crystal", index: crystal };
      events.push({ kind: "crystal", index: crystal });
      return events;
    }
    const end = this.level.end;
    if (end !== null && touchesEnd(hero, end)) {
      this.ended = true;
      hero.vx = 0;
      events.push({ kind: "end" });
    }
    return events;
  }

  /** Pointing at a crystal and pressing B (PG2B): it is pulled in by a beam if it is near enough, then asks. True if it
   *  started. */
  grab(index: number): boolean {
    if (!this.canGrab(index)) return false;
    this.pulling = { index, from: this.clock };
    return true;
  }

  /** The crystal could be pulled in now: there, not taken, near enough, and none on its way already. */
  canGrab(index: number): boolean {
    const cell = this.level.crystals[index];
    if (this.still || this.pulling !== null || cell === undefined || this.crystalsTaken[index] === true) return false;
    const hero = this.hero;
    return Math.hypot(cell.col + 0.5 - (hero.x + HERO_W / 2), cell.row + 0.5 - (hero.y + HERO_H / 2)) <= GRAB_RANGE;
  }

  /** Where a crystal is now, in tiles (its middle): where it floats, or on its way in. */
  crystalAt(index: number): { x: number; y: number } | null {
    const cell = this.level.crystals[index];
    if (cell === undefined) return null;
    const home = { x: cell.col + 0.5, y: cell.row + 0.5 };
    const pulled = this.pulling;
    const held = this.#held === index;
    if (!held && (pulled === null || pulled.index !== index)) return home;
    const t = held || pulled === null ? 1 : Math.min(1, (this.clock - pulled.from) / GRAB_MS);
    const ease = t * t * (3 - 2 * t);
    const hero = this.hero;
    return { x: home.x + (hero.x + HERO_W / 2 - home.x) * ease, y: home.y + (hero.y + HERO_H / 2 - 0.4 - home.y) * ease };
  }

  /** A zoom down landed on crumbly floor or a cracked rock: it breaks (crumbly floor along its run), and the astronaut
   *  drops on through. */
  #breakUnder(events: WorldEvent[]): void {
    const hero = this.hero;
    const row = Math.round(hero.y + HERO_H);
    const cells: Cell[] = [];
    for (let col = Math.floor(hero.x); col <= Math.floor(hero.x + HERO_W - 1e-6); col += 1) {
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
    events.push({ kind: "broke", cells: unique });
  }

  /** A spin reaches a cracked rock beside the astronaut: it breaks. */
  #breakBeside(events: WorldEvent[]): void {
    const hero = this.hero;
    const cells: Cell[] = [];
    for (let col = Math.floor(hero.x - SPIN_REACH); col <= Math.floor(hero.x + HERO_W + SPIN_REACH); col += 1) {
      for (let row = Math.floor(hero.y + 1e-6); row <= Math.floor(hero.y + HERO_H - 1e-6); row += 1) {
        if (this.level.rows[row]?.[col] === "o" && breakableAt(this.level, col, row)) cells.push({ col, row });
      }
    }
    if (cells.length === 0) return;
    this.level = breakCells(this.level, cells);
    events.push({ kind: "broke", cells });
  }

  /** Solid ground where the astronaut's box would be at (x, y). */
  #wallAt(x: number, y: number): boolean {
    for (let col = Math.floor(x); col <= Math.floor(x + HERO_W - 1e-6); col += 1) {
      for (let row = Math.floor(y + 1e-6); row <= Math.floor(y + HERO_H - 1e-6); row += 1) if (solidAt(this.level, col, row)) return true;
    }
    return false;
  }

  /** A right answer: a heart back, up to three. True if one came back. */
  heal(): boolean {
    if (this.hearts >= HEARTS) return false;
    this.hearts += 1;
    return true;
  }

  /** No hearts left: back to the last beacon lit (or the start), standing, with every heart back. */
  #backToBeacon(): void {
    const hero = this.hero;
    hero.x = this.#checkpoint.x;
    hero.y = this.#checkpoint.y;
    hero.vx = 0;
    hero.vy = 0;
    hero.poundFrom = null;
    hero.doubled = false;
    hero.riding = null;
    this.#timing.reset();
    this.hearts = HEARTS;
    this.returnedAt = this.clock;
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
    if (this.#held === index) this.#held = null;
    if (this.waiting?.kind === "crystal" && this.waiting.index === index) this.waiting = null;
  }

  /** The gates still closed. */
  get gatesLeft(): number {
    return this.gatesOpen.filter((open) => !open).length;
  }

  /** The tests' hook (scope §9: "a test hook moves the astronaut to the next gate"): puts the astronaut against the
   *  next closed gate, or at the end when every gate is open, so the next step touches it. */
  skipAhead(): void {
    if (this.still) return;
    const next = this.level.gates.findIndex((_, i) => !this.gatesOpen[i]);
    const target = next >= 0 ? this.level.gates[next] : this.level.end;
    if (target === undefined || target === null) return;
    const hero = this.hero;
    hero.x = next >= 0 ? target.col - HERO_W : target.col + (1 - HERO_W) / 2;
    hero.y = target.row + 1 - HERO_H;
    hero.vx = next >= 0 ? 1 : 0;
    hero.vy = 0;
    hero.onGround = true;
    this.#timing.reset();
  }

  /** The tests' hook (PG2A): puts the astronaut on the ground beside the nearest alien before the next closed gate
   *  (on whichever side has ground), facing it, and says which way to run to bump it; null if there is none. */
  besideAlien(): "left" | "right" | null {
    if (this.still) return null;
    const hero = this.hero;
    const gate = this.level.gates.find((_, i) => !this.gatesOpen[i]);
    const before = this.aliens
      .filter((a) => isHere(a, this.clock) && (gate === undefined || a.x < gate.col - 1.5))
      .sort((a, b) => Math.abs(a.x - hero.x) - Math.abs(b.x - hero.x));
    for (const alien of before) {
      const feet = Math.round(alien.y + ALIEN_H);
      const ground = (x: number) => standable(this.level, Math.floor(x), feet) && standable(this.level, Math.floor(x + HERO_W - 0.01), feet);
      const sides = [
        { x: alien.x - HERO_W - 0.4, way: "right" as const },
        { x: alien.x + ALIEN_W + 0.4, way: "left" as const },
      ];
      const side = sides.find((s) => ground(s.x) && !touchesGate({ ...hero, x: s.x, y: feet - HERO_H }, gate ?? { col: -9, row: 0 }));
      if (side === undefined) continue;
      hero.x = side.x;
      hero.y = feet - HERO_H;
      hero.vx = 0;
      hero.vy = 0;
      hero.onGround = true;
      hero.facing = side.way === "right" ? 1 : -1;
      hero.poundFrom = null;
      this.#timing.reset();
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
        hero.x = at.x;
        hero.y = at.y;
        hero.vx = 0;
        hero.vy = 0;
        hero.onGround = true;
        hero.poundFrom = null;
        this.#timing.reset();
        return index;
      }
    }
    return null;
  }

  /** The tests' hook (PG2B): stands the astronaut in a cell, still. */
  placeAt(col: number, row: number): void {
    const at = heroAt(col, row);
    Object.assign(this.hero, { x: at.x, y: at.y, vx: 0, vy: 0, poundFrom: null, riding: null });
    this.#timing.reset();
  }

  #lastLit(): number {
    let last = -1;
    this.level.beacons.forEach((beacon, index) => {
      if (this.beaconsLit[index] && (last < 0 || beacon.col > (this.level.beacons[last]?.col ?? 0))) last = index;
    });
    return last;
  }
}

/** Against a closed gate's left side, or inside its column, at any height (a gate is only met from the left, and
 *  goes up to the sky: PG2A). */
export function touchesGate(hero: Hero, gate: Cell): boolean {
  return hero.x + HERO_W >= gate.col - 0.02 && hero.x < gate.col + 1 && hero.y < gate.row + 1;
}

export function touchesCrystal(hero: Hero, crystal: Cell): boolean {
  const cx = crystal.col + 0.5;
  const cy = crystal.row + 0.5;
  return hero.x - CRYSTAL_REACH < cx && hero.x + HERO_W + CRYSTAL_REACH > cx && hero.y - CRYSTAL_REACH < cy && hero.y + HERO_H + CRYSTAL_REACH > cy;
}

/** At the airlock: the astronaut's middle past the end cell's left part, at any height (a jump over it still ends the
 *  level). */
export function touchesEnd(hero: Hero, end: Cell): boolean {
  return hero.x + HERO_W / 2 >= end.col + 0.3;
}
