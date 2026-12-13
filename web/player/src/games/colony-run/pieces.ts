// PG2B's moving level pieces (scope-platform-game.md §3.5): walkways that slide to and fro, walkways that drop a
// moment after the astronaut lands on one (and come back), and oxygen bubbles that give a heart back (and come back).
// Plain code in tiles and seconds, as the astronaut's movement; the world (world.ts) steps them and carries a rider.
import type { Surface } from "./hero";
import type { Cell, PlatformRun } from "./level";

// [ASSUMPTION: the numbers, to tune on the television.]
/** A moving walkway's speed, tiles a second. */
export const MOVER_SPEED = 2;
/** A falling walkway drops this long after it is landed on (ms; it shakes meanwhile), falls with this pull (tiles a
 *  second per second), and is back where it was this long after it fell out of the level (ms). */
export const FALL_DELAY_MS = 600;
const FALL_PULL = 18;
export const FALLER_BACK_MS = 3000;
/** A popped oxygen bubble is back after this long (ms). */
export const BUBBLE_BACK_MS = 15000;
/** A bubble is touched within this much of its middle (tiles). */
const BUBBLE_REACH = 0.5;

export interface Platform {
  readonly run: PlatformRun;
  /** Its left edge and top, in tiles. */
  x: number;
  y: number;
  dir: 1 | -1;
  vy: number;
  /** When the astronaut first landed on a falling one (the `now` clock), or null. */
  stoodAt: number | null;
  /** Gone (fallen out of the level) until this time, else 0. */
  awayUntil: number;
  /** How far it moved in the last step, to carry its rider. */
  dx: number;
  dy: number;
}

export function platformAt(run: PlatformRun): Platform {
  return { run, x: run.col, y: run.row, dir: 1, vy: 0, stoodAt: null, awayUntil: 0, dx: 0, dy: 0 };
}

/** One step: a moving one slides and turns at the ends of its track; a falling one counts down once `ridden`, then
 *  drops out of the level, and comes back. */
export function stepPlatform(p: Platform, dt: number, now: number, ridden: boolean, levelHeight: number): void {
  p.dx = 0;
  p.dy = 0;
  if (p.run.kind === "mover") {
    let next = p.x + p.dir * MOVER_SPEED * dt;
    if (next >= p.run.to) {
      next = p.run.to;
      p.dir = -1;
    } else if (next <= p.run.from) {
      next = p.run.from;
      p.dir = 1;
    }
    p.dx = next - p.x;
    p.x = next;
    return;
  }
  if (p.awayUntil !== 0) {
    if (now < p.awayUntil) return;
    p.x = p.run.col;
    p.y = p.run.row;
    p.vy = 0;
    p.stoodAt = null;
    p.awayUntil = 0;
  }
  if (p.stoodAt === null && ridden) p.stoodAt = now;
  if (p.stoodAt === null || now - p.stoodAt < FALL_DELAY_MS) return;
  p.vy += FALL_PULL * dt;
  p.dy = p.vy * dt;
  p.y += p.dy;
  if (p.y > levelHeight + 2) p.awayUntil = now + FALLER_BACK_MS;
}

/** Its top edge for landing on; one that has fallen away cannot be landed on. */
export function surfaceOf(p: Platform): Surface {
  return { x: p.x, y: p.awayUntil !== 0 ? Number.POSITIVE_INFINITY : p.y, w: p.run.length };
}

/** A falling walkway counting down to its drop (it shakes). */
export function shaking(p: Platform, now: number): boolean {
  return p.run.kind === "faller" && p.stoodAt !== null && p.awayUntil === 0 && now - p.stoodAt < FALL_DELAY_MS;
}

export interface Bubble {
  readonly cell: Cell;
  /** Popped until this time (the `now` clock), else 0. */
  awayUntil: number;
}

export function bubbleAt(cell: Cell): Bubble {
  return { cell, awayUntil: 0 };
}

export function bubbleHere(b: Bubble, now: number): boolean {
  return now >= b.awayUntil;
}

/** The astronaut's box (x, y, w, h in tiles) touches the bubble. */
export function touchesBubble(box: { x: number; y: number; w: number; h: number }, b: Bubble): boolean {
  const cx = b.cell.col + 0.5;
  const cy = b.cell.row + 0.5;
  return box.x - BUBBLE_REACH < cx && box.x + box.w + BUBBLE_REACH > cx && box.y - BUBBLE_REACH < cy && box.y + box.h + BUBBLE_REACH > cy;
}
