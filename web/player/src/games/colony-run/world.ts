// One Colony Run level being played (PG2, scope-platform-game.md §3): the astronaut, the aliens, the gates, crystals,
// beacons and the end, stepped in tiles and seconds. Plain code with no drawing, so it is tested without a browser;
// the scene (scene.ts) draws it and the screen (ColonyRun.tsx) asks the questions.
//
// Walking into a closed gate, or touching a crystal, stops the level until the screen says the question is over: the
// gate then opens whatever the answer (no fail state, PD10), and the crystal pops. A beacon lights when the astronaut
// passes it, and a fall into a crater brings the astronaut back to the last one lit (or the start).
import { ALIEN_W, type Alien, alienAt, stepAlien, touch, whoosh } from "./aliens";
import { DEFAULT_FEEL, type Feel } from "./feel";
import { bump, type Hero, HERO_H, HERO_W, heroAt, JumpTiming, type Moves, stepHero } from "./hero";
import { type Cell, GATE_HEIGHT, type Level, openGate } from "./level";

/** The level's clock moves in steps this long (s), at any frame rate. */
export const STEP = 1 / 120;
/** A crystal is touched within this much of its middle (tiles). */
const CRYSTAL_REACH = 0.45;
/** Jumping on an alien bounces the astronaut up this high (tiles), higher with jump held. */
const BOUNCE = 1.2;
const BOUNCE_HELD = 2.2;

export type WorldEvent =
  | { readonly kind: "jumped" | "landed" | "stomp" | "bump" | "fellBack" | "end" }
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
  /** When the astronaut last came back from a fall (the clock), for the scene to float it in. */
  returnedAt = Number.NEGATIVE_INFINITY;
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
    const feetBefore = hero.y + HERO_H;
    hero.safe = { ...this.#checkpoint };
    const e = stepHero(hero, moves, STEP, this.clock, this.level, this.#feel, this.#timing);
    hero.safe = { ...this.#checkpoint };
    if (e.jumped) events.push({ kind: "jumped" });
    if (e.landed) events.push({ kind: "landed" });
    if (e.fellBack) {
      this.returnedAt = this.clock;
      events.push({ kind: "fellBack" });
    }

    for (const alien of this.aliens) {
      const hit = touch(hero, feetBefore, alien, this.clock);
      if (hit === "stomp") {
        whoosh(alien, this.clock);
        hero.vy = -Math.sqrt(2 * this.#feel.gravity * (moves.jump ? BOUNCE_HELD : BOUNCE));
        events.push({ kind: "stomp" });
      } else if (hit === "bump") {
        bump(hero, alien.x + ALIEN_W / 2, this.clock);
        events.push({ kind: "bump" });
      }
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
    const crystal = this.level.crystals.findIndex((c, i) => !this.crystalsTaken[i] && touchesCrystal(hero, c));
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

  #lastLit(): number {
    let last = -1;
    this.level.beacons.forEach((beacon, index) => {
      if (this.beaconsLit[index] && (last < 0 || beacon.col > (this.level.beacons[last]?.col ?? 0))) last = index;
    });
    return last;
  }
}

/** Against a closed gate's left side, or inside its column (a gate is only met from the left). */
export function touchesGate(hero: Hero, gate: Cell): boolean {
  const top = gate.row - GATE_HEIGHT + 1;
  const across = hero.x + HERO_W >= gate.col - 0.02 && hero.x < gate.col + 1;
  const down = hero.y < gate.row + 1 && hero.y + HERO_H > top;
  return across && down;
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
