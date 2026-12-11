// The astronaut's movement (PG0): plain functions over the level's grid, in tiles and seconds, so they are tested
// without a browser and PG2's finishability test can use the same rules. Phaser only draws the result. A step is
// short (the caller steps at 120 a second), so nothing moves far enough in one step to pass through a tile.
import { type Feel, jumpSpeed } from "./feel";
import { type Level, oneWayAt, solidAt } from "./level";

/** The astronaut's box, in tiles: a little narrower than a tile, so gaps one tile wide can be dropped into. */
export const HERO_W = 0.7;
export const HERO_H = 0.95;
/** How hard a bump from an alien pushes back, tiles a second, and how long the astronaut flashes (no harm). */
export const BUMP_SPEED = 7;
export const BUMP_MS = 900;

export interface Moves {
  readonly left: boolean;
  readonly right: boolean;
  /** Jump held. */
  readonly jump: boolean;
}

export const NO_MOVES: Moves = { left: false, right: false, jump: false };

export interface Hero {
  /** The box's top-left corner, in tiles. */
  x: number;
  y: number;
  /** Tiles a second; y grows downwards. */
  vx: number;
  vy: number;
  onGround: boolean;
  facing: 1 | -1;
  /** Until when a bump makes it flash and pushes it (the `now` clock), else 0. */
  bumpedUntil: number;
  /** Where it last stood on solid ground, to come back to after a fall. */
  safe: { x: number; y: number };
}

export function heroAt(col: number, row: number): Hero {
  const x = col + (1 - HERO_W) / 2;
  const y = row + 1 - HERO_H;
  return { x, y, vx: 0, vy: 0, onGround: false, facing: 1, bumpedUntil: 0, safe: { x, y } };
}

/** Jump timing: the grace period after an edge, the early press, and the short hop when jump is let go. */
export class JumpTiming {
  private lastGround = Number.NEGATIVE_INFINITY;
  private lastPress = Number.NEGATIVE_INFINITY;
  private held = false;
  private rising = false;

  /** Call once a step. `jump`: start a jump now. `cut`: jump was let go while rising. */
  step(now: number, onGround: boolean, held: boolean, feel: Feel): { jump: boolean; cut: boolean } {
    if (onGround) this.lastGround = now;
    if (held && !this.held) this.lastPress = now;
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
    return { jump, cut };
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
  landed: boolean;
  /** Fell out of the bottom of the level and was put back where it last stood. */
  fellBack: boolean;
}

function approach(value: number, target: number, by: number): number {
  return value < target ? Math.min(target, value + by) : Math.max(target, value - by);
}

/** One step of `dt` seconds. Changes `hero` and says what happened. */
export function stepHero(hero: Hero, moves: Moves, dt: number, now: number, level: Level, feel: Feel, timing: JumpTiming): StepEvents {
  const events: StepEvents = { jumped: false, landed: false, fellBack: false };
  const bumped = now < hero.bumpedUntil;
  const direction = bumped ? 0 : (moves.right ? 1 : 0) - (moves.left ? 1 : 0);
  if (direction !== 0) hero.facing = direction > 0 ? 1 : -1;

  // Across: speed up towards the stick's way; stop a little quicker than starting, so a child can stop on a ledge.
  if (!bumped) {
    const accel = feel.runAccel * (hero.onGround ? 1 : feel.airControl);
    const rate = direction === 0 ? accel * (hero.onGround ? 1.5 : 0.5) : accel;
    hero.vx = approach(hero.vx, direction * feel.runSpeed, rate * dt);
  }

  // Up and down: the jump's timing, then gravity (stronger on the way down).
  const { jump, cut } = timing.step(now, hero.onGround, !bumped && moves.jump, feel);
  if (jump) {
    hero.vy = -jumpSpeed(feel);
    hero.onGround = false;
    events.jumped = true;
  } else if (cut && hero.vy < 0) {
    hero.vy *= feel.tapCut;
  }
  hero.vy = Math.min(feel.maxFall, hero.vy + feel.gravity * (hero.vy > 0 ? feel.fallMultiplier : 1) * dt);

  moveAcross(hero, hero.vx * dt, level);
  const wasOnGround = hero.onGround;
  moveDown(hero, hero.vy * dt, level);
  if (hero.onGround && !wasOnGround) events.landed = true;
  if (hero.onGround && solidUnder(hero, level)) hero.safe = { x: hero.x, y: hero.y };

  if (hero.y > level.height + 1) {
    hero.x = hero.safe.x;
    hero.y = hero.safe.y;
    hero.vx = 0;
    hero.vy = 0;
    timing.reset();
    events.fellBack = true;
  }
  return events;
}

/** Knocked back from an alien at `fromX` (its middle): pushed away and up, flashing for a moment. No harm done. */
export function bump(hero: Hero, fromX: number, now: number): void {
  const away = hero.x + HERO_W / 2 < fromX ? -1 : 1;
  hero.vx = away * BUMP_SPEED;
  hero.vy = -BUMP_SPEED * 0.6;
  hero.onGround = false;
  hero.bumpedUntil = now + BUMP_MS;
}

/** A box edge this close to a grid line counts as on it (sums of tiles and speeds are not exact). */
const EPS = 1e-6;

/** The columns (or rows) a box from `from`, `size` long, covers: an edge on a grid line does not reach the next tile. */
const span = (from: number, size: number): [number, number] => [Math.floor(from + EPS), Math.ceil(from + size - EPS) - 1];

function moveAcross(hero: Hero, dx: number, level: Level): void {
  if (dx === 0) return;
  hero.x += dx;
  const [top, bottom] = span(hero.y, HERO_H);
  const col = dx > 0 ? Math.floor(hero.x + HERO_W - EPS) : Math.floor(hero.x + EPS);
  for (let row = top; row <= bottom; row += 1) {
    if (solidAt(level, col, row)) {
      hero.x = dx > 0 ? col - HERO_W : col + 1;
      hero.vx = 0;
      return;
    }
  }
}

function moveDown(hero: Hero, dy: number, level: Level): void {
  const [left, right] = span(hero.x, HERO_W);
  hero.onGround = false;
  if (dy < 0) {
    hero.y += dy;
    const row = Math.floor(hero.y + EPS);
    for (let col = left; col <= right; col += 1) {
      if (solidAt(level, col, row)) {
        hero.y = row + 1;
        hero.vy = 0;
        return;
      }
    }
    return;
  }
  const before = hero.y + HERO_H;
  hero.y += dy;
  const after = hero.y + HERO_H;
  // Every row whose top the feet reached in this step, nearest first: ground stops them, and so does a platform,
  // which the feet can only reach from above.
  for (let row = Math.ceil(before - EPS); row <= Math.floor(after + EPS); row += 1) {
    for (let col = left; col <= right; col += 1) {
      if (solidAt(level, col, row) || oneWayAt(level, col, row)) {
        hero.y = row - HERO_H;
        hero.vy = 0;
        hero.onGround = true;
        return;
      }
    }
  }
}

/** Standing on solid ground (not a platform's edge over a drop): somewhere safe to come back to. */
function solidUnder(hero: Hero, level: Level): boolean {
  const row = Math.round(hero.y + HERO_H);
  const [left, right] = span(hero.x, HERO_W);
  for (let col = left; col <= right; col += 1) if (!solidAt(level, col, row)) return false;
  return true;
}
