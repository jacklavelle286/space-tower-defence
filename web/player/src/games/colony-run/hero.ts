// The astronaut's movement (PG0): plain functions over the level's grid, in tiles and seconds, so they are tested
// without a browser and PG2's finishability test can use the same rules. Phaser only draws the result. A step is
// short (the caller steps at 120 a second), so nothing moves far enough in one step to pass through a tile.
import { type Feel, jumpSpeed } from "./feel";
import { type Cell, type Level, lowGravityAt, oneWayAt, padAt, slipperyAt, solidAt, TUNNEL } from "./level";

/** The astronaut's box, in tiles: a little narrower than a tile, so gaps one tile wide can be dropped into. */
export const HERO_W = 0.7;
export const HERO_H = 0.95;
/** How hard a bump from an alien pushes back, tiles a second, and how long the astronaut flashes (no harm). */
export const BUMP_SPEED = 7;
export const BUMP_MS = 900;
/** PG6: on slippery ice the astronaut speeds up and slows down at this share of the usual rate [ASSUMPTION]. */
export const ICE_GRIP = 0.18;

// PG2A's moves (scope §3.5) [ASSUMPTION: the numbers, to tune on the television as PG0's were].
/** Sprinting, the top speed is this many times the run. */
export const SPRINT = 1.6;
/** A second jump in the air goes this high (tiles), once until the astronaut lands. */
export const DOUBLE_JUMP_HEIGHT = 2;
/** A spin lasts this long (ms), then rests this long before the next. */
export const SPIN_MS = 400;
export const SPIN_REST_MS = 600;
/** While spinning in the air the astronaut falls no faster than this (tiles a second): a little float. */
const SPIN_FALL = 3;
/** A zoom down stops in the air this long (ms), then drops at this speed (tiles a second). */
export const POUND_HANG_MS = 120;
export const POUND_SPEED = 22;

// PG2B's level pieces (scope §3.5) [ASSUMPTION: to tune on the television].
/** A bounce pad throws the astronaut this high (tiles). */
export const PAD_HEIGHT = 6.5;
/** In low gravity, gravity is this share of the usual, and the fastest fall this share. */
export const LOW_GRAVITY = 1 / 3;
const LOW_FALL = 0.45;

// PG4B's moving power-ups (scope §3.6) [ASSUMPTION: the numbers, to tune on the television].
/** What a moving power-up changes in the astronaut's own movement (the world sets it from the power-up held). */
export type Gear = "rocket" | "boots" | "dash" | "shrink" | "mega" | "gravity";
/** The rocket pack blasts this high (tiles), spinning, once until landing; jump held, it falls no faster than this. */
export const ROCKET_HEIGHT = 5;
const ROCKET_FLOAT = 2.2;
/** Moon boots: jumps this many times as high. */
export const BOOTS_JUMP = 1.5;
/** The comet dash: this fast (tiles a second) for this long (ms), so about 4 tiles; then this long before the next. */
export const DASH_SPEED = 16;
export const DASH_MS = 250;
export const DASH_REST_MS = 1000;
/** The shrink ray's size, and the mega suit's (times the astronaut's own). */
export const SMALL = 0.5;
export const MEGA = 3;
/** Shrunk, the astronaut falls no faster than this share of the usual: a little float. */
const SMALL_FALL = 0.6;
/** The star shield's run, this many times the usual (PG4C) [ASSUMPTION]. */
export const STAR_RUN = 1.2;

/** Something that moves and holds up what lands on it (a moving or falling walkway, PG2B): its top edge, in tiles. */
export interface Surface {
  readonly x: number;
  readonly y: number;
  readonly w: number;
}

export interface Moves {
  readonly left: boolean;
  readonly right: boolean;
  /** Jump held. */
  readonly jump: boolean;
  /** Sprint held (PG2A). */
  readonly sprint?: boolean;
  /** Spin asked for (a shake or its key; PG2A): a spin starts when this turns on. */
  readonly spin?: boolean;
  /** Zoom down asked for (PG2A): starts in the air when this turns on. */
  readonly pound?: boolean;
  /** Grab held (the remote's B, PG2B): the scene pulls in the crystal pointed at when this turns on. */
  readonly grab?: boolean;
}

export const NO_MOVES: Moves = { left: false, right: false, jump: false };

export interface Hero {
  /** The box's top-left corner, in tiles. */
  x: number;
  y: number;
  /** The box's size, in tiles: HERO_W by HERO_H, half that shrunk, three times it in the mega suit (PG4B). */
  w: number;
  h: number;
  /** Which way gravity pulls: 1 down, -1 up (the gravity boots, PG4B). */
  gravity: 1 | -1;
  /** The moving power-up held, as it changes the movement (PG4B), or null. */
  gear: Gear | null;
  /** The rocket pack used since the astronaut last landed; jumped since it last landed (the moon boots' shockwave). */
  rocketed: boolean;
  airJump: boolean;
  /** Running a little faster (the star shield, PG4C). */
  fast: boolean;
  /** Dashing until this time, and resting until this one (the `now` clock), else 0 (PG4B). */
  dashUntil: number;
  dashRest: number;
  /** Tiles a second; y grows downwards. */
  vx: number;
  vy: number;
  onGround: boolean;
  facing: 1 | -1;
  /** Until when a bump makes it flash and pushes it (the `now` clock), else 0. */
  bumpedUntil: number;
  /** Where it last stood on solid ground, to come back to after a fall (as its own size's box: see `standAt`). */
  safe: { x: number; y: number };
  /** The double jump used, until it lands (PG2A). */
  doubled: boolean;
  /** Spinning until this time, and resting until this one (the `now` clock), else 0. */
  spinUntil: number;
  restUntil: number;
  /** A zoom down: when it began (the `now` clock), or null. */
  poundFrom: number | null;
  /** Spin and zoom down as last asked, to start each on a new press only. */
  asked: { spin: boolean; pound: boolean };
  /** The moving walkway it stands on (its index among the surfaces), or null (PG2B). */
  riding: number | null;
}

export function heroAt(col: number, row: number): Hero {
  const x = col + (1 - HERO_W) / 2;
  const y = row + 1 - HERO_H;
  return {
    x,
    y,
    w: HERO_W,
    h: HERO_H,
    gravity: 1,
    gear: null,
    rocketed: false,
    airJump: false,
    fast: false,
    dashUntil: 0,
    dashRest: 0,
    vx: 0,
    vy: 0,
    onGround: false,
    facing: 1,
    bumpedUntil: 0,
    safe: { x, y },
    doubled: false,
    spinUntil: 0,
    restUntil: 0,
    poundFrom: null,
    asked: { spin: false, pound: false },
    riding: null,
  };
}

/** Puts the astronaut where a box of its own size would stand at `at` (that box's top-left): the same feet and middle,
 *  whatever size it is now. */
export function standAt(hero: Hero, at: { x: number; y: number }): void {
  hero.x = at.x + (HERO_W - hero.w) / 2;
  hero.y = at.y + HERO_H - hero.h;
}

/** Where the astronaut is, as a box of its own size with the same feet and middle (the inverse of `standAt`). */
export function ownBox(hero: Hero): { x: number; y: number } {
  return { x: hero.x + (hero.w - HERO_W) / 2, y: hero.y + hero.h - HERO_H };
}

/** Dashing (PG4B). */
export function dashing(hero: Hero, now: number): boolean {
  return now < hero.dashUntil;
}

/** Starts a comet dash (PG4B), if the last one has rested. True if it did. */
export function dash(hero: Hero, now: number): boolean {
  if (now < hero.dashRest || now < hero.bumpedUntil) return false;
  hero.dashUntil = now + DASH_MS;
  hero.dashRest = hero.dashUntil + DASH_REST_MS;
  hero.poundFrom = null;
  hero.vx = hero.facing * DASH_SPEED;
  hero.vy = 0;
  return true;
}

/** Turns gravity over, or back (the gravity boots, PG4B). */
export function flip(hero: Hero, to: 1 | -1): void {
  if (hero.gravity === to) return;
  hero.gravity = to;
  hero.onGround = false;
  hero.riding = null;
  hero.poundFrom = null;
  hero.vy = to * 2;
}

/** Changes the box's size, keeping its feet and middle (the head's side when gravity is over), if it fits there.
 *  True if it did. */
export function resize(hero: Hero, size: number, level: Level): boolean {
  const w = HERO_W * size;
  const h = HERO_H * size;
  if (w === hero.w && h === hero.h) return true;
  const x = hero.x + (hero.w - w) / 2;
  const y = hero.gravity === 1 ? hero.y + hero.h - h : hero.y;
  const [left, right] = span(x, w);
  const [top, bottom] = span(y, h);
  for (let col = left; col <= right; col += 1) for (let row = top; row <= bottom; row += 1) if (blocks(level, col, row, w)) return false;
  Object.assign(hero, { x, y, w, h });
  return true;
}

/** A cell stops the astronaut: solid ground, or a tunnel's rock to any but a shrunk one (PG4B). */
export function blocks(level: Level, col: number, row: number, w: number): boolean {
  if (w < HERO_W && level.rows[row]?.[col] === TUNNEL) return false;
  return solidAt(level, col, row);
}

export function spinning(hero: Hero, now: number): boolean {
  return now < hero.spinUntil;
}

/** Zooming down (stopped in the air, or dropping). */
export function pounding(hero: Hero): boolean {
  return hero.poundFrom !== null;
}

/** Jump timing: the grace period after an edge, the early press, and the short hop when jump is let go. */
export class JumpTiming {
  private lastGround = Number.NEGATIVE_INFINITY;
  private lastPress = Number.NEGATIVE_INFINITY;
  private held = false;
  private rising = false;

  /** Call once a step. `jump`: start a jump now. `cut`: jump was let go while rising. `pressed`: a new press this step
   *  that did not start a jump (in the air: the double jump's press). */
  step(now: number, onGround: boolean, held: boolean, feel: Feel): { jump: boolean; cut: boolean; pressed: boolean } {
    if (onGround) this.lastGround = now;
    const fresh = held && !this.held;
    if (fresh) this.lastPress = now;
    this.held = held;
    let jump = false;
    if (now - this.lastPress <= feel.bufferMs && now - this.lastGround <= feel.coyoteMs) {
      jump = true;
      this.lastPress = Number.NEGATIVE_INFINITY;
      this.lastGround = Number.NEGATIVE_INFINITY;
      this.rising = true;
    }
    let cut = false;
    if (this.rising && !held && !jump) {
      cut = true;
      this.rising = false;
    }
    if (onGround && !jump) this.rising = false;
    return { jump, cut, pressed: fresh && !jump };
  }

  /** The press went to a double jump: not kept for landing, and letting go early makes it lower too. */
  doubleJumped(): void {
    this.lastPress = Number.NEGATIVE_INFINITY;
    this.rising = true;
  }

  /** Forget everything (a fall back to safety, a new level). */
  reset(): void {
    this.lastGround = Number.NEGATIVE_INFINITY;
    this.lastPress = Number.NEGATIVE_INFINITY;
    this.rising = false;
  }
}

export interface StepEvents {
  jumped: boolean;
  /** A double jump (PG2A). */
  doubled: boolean;
  /** A spin began, a zoom down began, a zoom down landed (PG2A). */
  spun: boolean;
  pound: boolean;
  pounded: boolean;
  landed: boolean;
  /** Fell out of the bottom of the level and was put back where it last stood. */
  fellBack: boolean;
  /** Thrown up by a bounce pad (PG2B). */
  bounced: boolean;
  /** Stood on solid ground this step: `safe` is where (PG4). */
  stood: boolean;
  /** PG4B: the rocket pack blasted; the moon boots landed from a jump (the shockwave); gravity came back the right way
   *  up, out of the top of the level. */
  rocket: boolean;
  shockwave: boolean;
  righted: boolean;
  /** The solid cells the head bumped going up this step (PG4A: a supply pod pops). */
  bonked: Cell[];
}

function approach(value: number, target: number, by: number): number {
  return value < target ? Math.min(target, value + by) : Math.max(target, value - by);
}

/** One step of `dt` seconds. Changes `hero` and says what happened. */
export function stepHero(
  hero: Hero,
  moves: Moves,
  dt: number,
  now: number,
  level: Level,
  feel: Feel,
  timing: JumpTiming,
  surfaces: readonly Surface[] = [],
): StepEvents {
  const events: StepEvents = {
    jumped: false,
    doubled: false,
    spun: false,
    pound: false,
    pounded: false,
    landed: false,
    fellBack: false,
    bounced: false,
    stood: false,
    rocket: false,
    shockwave: false,
    righted: false,
    bonked: [],
  };
  const bumped = now < hero.bumpedUntil;
  if (bumped) {
    hero.poundFrom = null;
    hero.dashUntil = 0;
  }
  const g = hero.gravity;
  const gear = hero.gear;
  // A comet dash (PG4B): straight ahead, fast, with no gravity, until it ends.
  if (dashing(hero, now)) {
    hero.vx = hero.facing * DASH_SPEED;
    hero.vy = 0;
    hero.asked = { spin: moves.spin === true, pound: moves.pound === true };
    timing.step(now, hero.onGround, false, feel);
    moveAcross(hero, hero.vx * dt, level);
    if (hero.vx === 0) hero.dashUntil = 0;
    moveDown(hero, 0, level, surfaces);
    return events;
  }
  const dropping = hero.poundFrom !== null;
  const direction = bumped || dropping ? 0 : (moves.right ? 1 : 0) - (moves.left ? 1 : 0);
  if (direction !== 0) hero.facing = direction > 0 ? 1 : -1;

  // A spin, on a new ask, after the last one's rest; a zoom down, on a new ask in the air.
  const spinAsked = moves.spin === true;
  const poundAsked = moves.pound === true;
  if (spinAsked && !hero.asked.spin && !bumped && gear === "rocket" && !hero.rocketed) {
    // The rocket pack (PG4B): straight up, spinning all the way, once until it lands.
    const speed = Math.sqrt(2 * feel.gravity * ROCKET_HEIGHT);
    hero.vy = -g * speed;
    hero.onGround = false;
    hero.poundFrom = null;
    hero.rocketed = true;
    // No jump or double jump takes over from the blast (jump pressed now is for the float down).
    hero.doubled = true;
    timing.reset();
    hero.spinUntil = now + (speed / feel.gravity) * 1000;
    hero.restUntil = hero.spinUntil + SPIN_REST_MS;
    events.rocket = true;
  } else if (spinAsked && !hero.asked.spin && !bumped && now >= hero.restUntil) {
    hero.spinUntil = now + SPIN_MS;
    hero.restUntil = hero.spinUntil + SPIN_REST_MS;
    events.spun = true;
  }
  if (poundAsked && !hero.asked.pound && !bumped && g === 1 && !hero.onGround && !groundWithin(hero, level, ON_GROUND, surfaces) && hero.poundFrom === null) {
    hero.poundFrom = now;
    hero.vx = 0;
    hero.vy = 0;
    events.pound = true;
  }
  hero.asked = { spin: spinAsked, pound: poundAsked };

  // Across: speed up towards the stick's way; stop a little quicker than starting, so a child can stop on a ledge.
  if (!bumped && hero.poundFrom === null) {
    // On slippery ice (PG6) it is slow to get going and slower to stop: it slides.
    const grip = hero.onGround && onIce(hero, level) ? ICE_GRIP : 1;
    const accel = feel.runAccel * (hero.onGround ? 1 : feel.airControl) * grip;
    const rate = direction === 0 ? accel * (hero.onGround ? 1.5 : 0.5) : accel;
    hero.vx = approach(hero.vx, direction * feel.runSpeed * (moves.sprint === true ? SPRINT : 1) * (hero.fast ? STAR_RUN : 1), rate * dt);
  }

  // Up and down: the jump's timing (and a double jump in the air), then gravity (stronger on the way down).
  const { jump, cut, pressed } = timing.step(now, hero.onGround, !bumped && moves.jump, feel);
  // Moon boots jump higher (PG4B): the speed for half as high again.
  const lift = gear === "boots" ? Math.sqrt(BOOTS_JUMP) : 1;
  if (hero.poundFrom !== null) {
    // Stopped for a moment, then straight down, fast.
    hero.vx = 0;
    hero.vy = now - hero.poundFrom < POUND_HANG_MS ? 0 : POUND_SPEED;
  } else if (jump) {
    hero.vy = -g * jumpSpeed(feel) * lift;
    hero.onGround = false;
    hero.airJump = true;
    events.jumped = true;
  } else if (pressed && !hero.onGround && !hero.doubled && !bumped && !nearGround(hero, level, feel, surfaces)) {
    hero.vy = -g * Math.sqrt(2 * feel.gravity * DOUBLE_JUMP_HEIGHT) * lift;
    hero.doubled = true;
    hero.airJump = true;
    timing.doubleJumped();
    events.doubled = true;
  } else if (cut && hero.vy * g < 0) {
    hero.vy *= feel.tapCut;
  }
  if (hero.poundFrom === null) {
    // Low gravity (PG2B): a third of the pull, and a slow fall, so the astronaut floats. Gravity over (PG4B), all of
    // it the other way.
    const low = lowGravityAt(level, Math.floor(hero.x + hero.w / 2), Math.floor(hero.y + hero.h / 2));
    const pull = feel.gravity * (low ? LOW_GRAVITY : 1);
    const fastest = feel.maxFall * (low ? LOW_FALL : 1) * (hero.w < HERO_W ? SMALL_FALL : 1);
    const falling = hero.vy * g > 0;
    hero.vy = g * Math.min(fastest, hero.vy * g + pull * (falling ? feel.fallMultiplier : 1) * dt);
    if (spinning(hero, now) && !hero.onGround) hero.vy = g * Math.min(hero.vy * g, SPIN_FALL);
    // The rocket pack, jump held: a slow float down.
    if (gear === "rocket" && hero.rocketed && moves.jump && !hero.onGround) hero.vy = g * Math.min(hero.vy * g, ROCKET_FLOAT);
  }

  moveAcross(hero, hero.vx * dt, level);
  const wasOnGround = hero.onGround;
  events.bonked = moveDown(hero, hero.vy * dt, level, surfaces);
  if (hero.onGround && !wasOnGround) {
    events.landed = true;
    if (gear === "boots" && hero.airJump) events.shockwave = true;
  }
  if (hero.onGround) {
    hero.doubled = false;
    hero.rocketed = false;
    hero.airJump = false;
    if (hero.poundFrom !== null) {
      hero.poundFrom = null;
      events.pounded = true;
    }
  }
  // A bounce pad underfoot throws the astronaut up (a zoom down onto one too), with the double jump back.
  if (g === 1 && hero.onGround && hero.riding === null && onPad(hero, level)) {
    hero.vy = -Math.sqrt(2 * feel.gravity * PAD_HEIGHT);
    hero.onGround = false;
    hero.doubled = false;
    timing.reset();
    events.bounced = true;
  }
  if (g === 1 && hero.onGround && hero.riding === null && solidUnder(hero, level)) {
    hero.safe = ownBox(hero);
    events.stood = true;
  }

  // Gravity over and out of the top of the level: it comes back the right way up, and falls back in.
  if (g === -1 && hero.y + hero.h < -1) {
    hero.gravity = 1;
    hero.vy = 0;
    events.righted = true;
  }
  if (hero.y > level.height + 1) {
    standAt(hero, hero.safe);
    hero.vx = 0;
    hero.vy = 0;
    hero.poundFrom = null;
    hero.doubled = false;
    hero.riding = null;
    timing.reset();
    events.fellBack = true;
  }
  return events;
}

/** Knocked back from an alien at `fromX` (its middle): pushed away and up, flashing for a moment. No harm done. */
export function bump(hero: Hero, fromX: number, now: number): void {
  const away = hero.x + hero.w / 2 < fromX ? -1 : 1;
  hero.vx = away * BUMP_SPEED;
  hero.vy = -hero.gravity * BUMP_SPEED * 0.6;
  hero.onGround = false;
  hero.bumpedUntil = now + BUMP_MS;
  hero.poundFrom = null;
  hero.dashUntil = 0;
}

/** A box edge this close to a grid line counts as on it (sums of tiles and speeds are not exact). */
const EPS = 1e-6;

/** The columns (or rows) a box from `from`, `size` long, covers: an edge on a grid line does not reach the next tile. */
const span = (from: number, size: number): [number, number] => [Math.floor(from + EPS), Math.ceil(from + size - EPS) - 1];

function moveAcross(hero: Hero, dx: number, level: Level): void {
  if (dx === 0) return;
  hero.x += dx;
  const [top, bottom] = span(hero.y, hero.h);
  const col = dx > 0 ? Math.floor(hero.x + hero.w - EPS) : Math.floor(hero.x + EPS);
  for (let row = top; row <= bottom; row += 1) {
    if (blocks(level, col, row, hero.w)) {
      hero.x = dx > 0 ? col - hero.w : col + 1;
      hero.vx = 0;
      return;
    }
  }
}

/** Moves up or down; going up, says which solid cells the head bumped. With gravity over (PG4B), the other way: it
 *  lands on the undersides of solid cells, and nothing else holds it. */
function moveDown(hero: Hero, dy: number, level: Level, surfaces: readonly Surface[]): Cell[] {
  const [left, right] = span(hero.x, hero.w);
  const w = hero.w;
  hero.onGround = false;
  hero.riding = null;
  if (hero.gravity === -1) {
    if (dy > 0) {
      hero.y += dy;
      const row = Math.floor(hero.y + hero.h - EPS);
      for (let col = left; col <= right; col += 1) {
        if (blocks(level, col, row, w)) {
          hero.y = row - hero.h;
          hero.vy = 0;
          break;
        }
      }
      return [];
    }
    const before = hero.y;
    hero.y += dy;
    const after = hero.y;
    // Every row whose underside the head reached in this step, nearest first.
    for (let row = Math.floor(before + EPS) - 1; row >= Math.ceil(after - EPS) - 1; row -= 1) {
      for (let col = left; col <= right; col += 1) {
        if (blocks(level, col, row, w)) {
          hero.y = row + 1;
          hero.vy = 0;
          hero.onGround = true;
          return [];
        }
      }
    }
    return [];
  }
  if (dy < 0) {
    hero.y += dy;
    const row = Math.floor(hero.y + EPS);
    const bonked: Cell[] = [];
    for (let col = left; col <= right; col += 1) if (blocks(level, col, row, w)) bonked.push({ col, row });
    if (bonked.length > 0) {
      hero.y = row + 1;
      hero.vy = 0;
    }
    return bonked.filter((c) => solidAt(level, c.col, c.row));
  }
  const before = hero.y + hero.h;
  hero.y += dy;
  const after = hero.y + hero.h;
  // A moving walkway whose top the feet reached in this step, from above (PG2B); the nearest wins over the grid's.
  let landing = Number.POSITIVE_INFINITY;
  let riding: number | null = null;
  for (let i = 0; i < surfaces.length; i += 1) {
    const s = surfaces[i] as Surface;
    if (hero.x < s.x + s.w && hero.x + hero.w > s.x && before <= s.y + EPS && after >= s.y - EPS && s.y < landing) {
      landing = s.y;
      riding = i;
    }
  }
  // Every row whose top the feet reached in this step, nearest first: ground stops them, and so does a platform,
  // which the feet can only reach from above.
  for (let row = Math.ceil(before - EPS); row <= Math.floor(after + EPS) && row < landing; row += 1) {
    for (let col = left; col <= right; col += 1) {
      if (blocks(level, col, row, w) || oneWayAt(level, col, row)) {
        hero.y = row - hero.h;
        hero.vy = 0;
        hero.onGround = true;
        return [];
      }
    }
  }
  if (riding !== null) {
    hero.y = landing - hero.h;
    hero.vy = 0;
    hero.onGround = true;
    hero.riding = riding;
  }
  return [];
}

/** PG6: standing on slippery ice (any of the cells under the feet), the right way up. */
function onIce(hero: Hero, level: Level): boolean {
  if (hero.gravity !== 1) return false;
  const row = Math.round(hero.y + hero.h);
  const [left, right] = span(hero.x, hero.w);
  for (let col = left; col <= right; col += 1) if (slipperyAt(level, col, row)) return true;
  return false;
}

/** Standing in a bounce pad's cell. */
function onPad(hero: Hero, level: Level): boolean {
  const row = Math.round(hero.y + hero.h) - 1;
  const [left, right] = span(hero.x, hero.w);
  for (let col = left; col <= right; col += 1) if (padAt(level, col, row)) return true;
  return false;
}

/** A press when the astronaut will land within the early-press time (PG0's buffer), falling, is the next jump's early
 *  press, not a double jump; and never closer than this (tiles), for a slow fall. */
const NEAR_GROUND = 0.6;

/** Feet this close to something to stand on are on it (a zoom down needs some air). */
const ON_GROUND = 0.05;

function nearGround(hero: Hero, level: Level, feel: Feel, surfaces: readonly Surface[]): boolean {
  if (hero.vy * hero.gravity < 0) return false;
  if (hero.gravity === -1) {
    // Gravity over: a ceiling just over the head.
    const reach = Math.max(NEAR_GROUND, (-hero.vy * feel.bufferMs) / 1000);
    const [left, right] = span(hero.x, hero.w);
    for (let row = Math.floor(hero.y + EPS) - 1; row >= Math.floor(hero.y - reach); row -= 1) {
      for (let col = left; col <= right; col += 1) if (blocks(level, col, row, hero.w)) return true;
    }
    return false;
  }
  return groundWithin(hero, level, Math.max(NEAR_GROUND, (hero.vy * feel.bufferMs) / 1000), surfaces);
}

/** Something to stand on within `reach` tiles below the feet. */
function groundWithin(hero: Hero, level: Level, reach: number, surfaces: readonly Surface[]): boolean {
  const feet = hero.y + hero.h;
  if (surfaces.some((s) => hero.x < s.x + s.w && hero.x + hero.w > s.x && s.y >= feet - EPS && s.y <= feet + reach)) return true;
  const [left, right] = span(hero.x, hero.w);
  for (let row = Math.ceil(feet - EPS); row <= Math.floor(feet + reach); row += 1) {
    for (let col = left; col <= right; col += 1) if (blocks(level, col, row, hero.w) || oneWayAt(level, col, row)) return true;
  }
  return false;
}

/** Standing on solid ground (not a platform's edge over a drop): somewhere safe to come back to. */
function solidUnder(hero: Hero, level: Level): boolean {
  const row = Math.round(hero.y + hero.h);
  const [left, right] = span(hero.x, hero.w);
  for (let col = left; col <= right; col += 1) if (!solidAt(level, col, row)) return false;
  return true;
}
