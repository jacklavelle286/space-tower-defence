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

// PG6, PG7: the ice moon's icicles and Mars's lava geysers (the owner's choice, PD30). [ASSUMPTION: the numbers, to
// tune on the television.]
/** An icicle shakes this long once an astronaut passes under it (ms), falls with this pull (tiles a second per
 *  second), and grows back this long after it shattered (ms). It feels an astronaut this far to each side of its
 *  column and this many rows below it (tiles). */
export const ICICLE_SHAKE_MS = 500;
const ICICLE_PULL = 30;
export const ICICLE_BACK_MS = 4000;
const ICICLE_SIDE = 1;
const ICICLE_BELOW = 7;
/** An icicle's box inside its cell (tiles). */
export const ICICLE_W = 0.4;
export const ICICLE_H = 0.9;

export type IcicleMode = "hang" | "shake" | "fall" | "away";

export interface Icicle {
  readonly cell: Cell;
  mode: IcicleMode;
  /** Its top, in tiles (its cell's top while it hangs). */
  y: number;
  vy: number;
  /** When it began to shake, or shattered (the `now` clock). */
  since: number;
}

export function icicleAt(cell: Cell): Icicle {
  return { cell, mode: "hang", y: cell.row, vy: 0, since: 0 };
}

export function icicleBox(ic: Icicle): { x: number; y: number; w: number; h: number } {
  return { x: ic.cell.col + 0.5 - ICICLE_W / 2, y: ic.y, w: ICICLE_W, h: ICICLE_H };
}

/** A box (an astronaut's) under a hanging icicle, near enough to shake it loose. */
export function underIcicle(box: { x: number; y: number; w: number; h: number }, ic: Icicle): boolean {
  const mid = ic.cell.col + 0.5;
  return box.x < mid + ICICLE_SIDE && box.x + box.w > mid - ICICLE_SIDE && box.y >= ic.cell.row + 0.5 && box.y <= ic.cell.row + ICICLE_BELOW;
}

/** One step of an icicle: shake, fall, shatter on what it lands on (`solid`), grow back. "fell" as it lets go,
 *  "smashed" as it lands, "back" as it grows back. */
export function stepIcicle(ic: Icicle, dt: number, now: number, shaken: boolean, solid: (col: number, row: number) => boolean, levelHeight: number): "fell" | "smashed" | "back" | null {
  if (ic.mode === "hang") {
    if (shaken) {
      ic.mode = "shake";
      ic.since = now;
    }
    return null;
  }
  if (ic.mode === "shake") {
    if (now - ic.since < ICICLE_SHAKE_MS) return null;
    ic.mode = "fall";
    ic.vy = 0;
    return "fell";
  }
  if (ic.mode === "fall") {
    ic.vy += ICICLE_PULL * dt;
    ic.y += ic.vy * dt;
    const tip = ic.y + ICICLE_H;
    if (solid(ic.cell.col, Math.floor(tip)) || ic.y > levelHeight) {
      smash(ic, now);
      return "smashed";
    }
    return null;
  }
  if (now - ic.since < ICICLE_BACK_MS) return null;
  ic.mode = "hang";
  ic.y = ic.cell.row;
  return "back";
}

/** The icicle breaks (on the ground, or on an astronaut) and is gone a while. */
export function smash(ic: Icicle, now: number): void {
  ic.mode = "away";
  ic.since = now;
  ic.vy = 0;
}

/** A geyser is quiet, rumbles, then erupts, round and round (ms); each geyser starts its turn this much later than the
 *  one before it, so a row of them takes turns. An eruption throws an astronaut this high (tiles). */
export const GEYSER_QUIET_MS = 2400;
export const GEYSER_RUMBLE_MS = 600;
export const GEYSER_ERUPT_MS = 800;
const GEYSER_TURN = GEYSER_QUIET_MS + GEYSER_RUMBLE_MS + GEYSER_ERUPT_MS;
const GEYSER_STAGGER_MS = 1300;
export const GEYSER_HEIGHT = 6;
/** An eruption reaches this high above the geyser's cell (tiles). */
const GEYSER_REACH = 2.5;

export type GeyserPhase = "quiet" | "rumble" | "erupt";

/** The `index`th geyser's phase at `now`. */
export function geyserPhase(index: number, now: number): GeyserPhase {
  const t = (((now - index * GEYSER_STAGGER_MS) % GEYSER_TURN) + GEYSER_TURN) % GEYSER_TURN;
  if (t < GEYSER_QUIET_MS) return "quiet";
  return t < GEYSER_QUIET_MS + GEYSER_RUMBLE_MS ? "rumble" : "erupt";
}

/** A box (an astronaut's) in a geyser's spout: over its cell, and no higher than the eruption reaches. */
export function overGeyser(box: { x: number; y: number; w: number; h: number }, cell: Cell): boolean {
  const feet = box.y + box.h;
  return box.x < cell.col + 0.85 && box.x + box.w > cell.col + 0.15 && feet > cell.row - GEYSER_REACH && feet <= cell.row + 1.05;
}
