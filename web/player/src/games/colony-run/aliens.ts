// The aliens that patrol a Colony Run level (PG0, scope-platform-game.md §3.1): each walks its platform, turning at
// a wall or an edge. Jumped on from above, it whooshes back to its portal (it never dies) and comes back after a
// while; touched from the side, it bumps the astronaut back, which costs nothing.
import { HERO_H, HERO_W, type Hero } from "./hero";
import { type Cell, type Level, solidAt, standable } from "./level";

export const ALIEN_W = 0.8;
export const ALIEN_H = 0.8;
/** Tiles a second. */
export const ALIEN_SPEED = 1.5;
/** How long a whooshed alien is away before it comes back to where it started (ms). */
export const ALIEN_AWAY_MS = 4000;
/** The astronaut's feet within this much of the alien's top, falling, counts as landing on it. */
const STOMP_REACH = 0.35;

export interface Alien {
  x: number;
  y: number;
  dir: 1 | -1;
  /** Gone until this time (the `now` clock), else 0. */
  awayUntil: number;
  readonly home: { readonly x: number; readonly y: number };
}

export function alienAt(cell: Cell): Alien {
  const x = cell.col + (1 - ALIEN_W) / 2;
  const y = cell.row + 1 - ALIEN_H;
  return { x, y, dir: -1, awayUntil: 0, home: { x, y } };
}

export function isHere(alien: Alien, now: number): boolean {
  return now >= alien.awayUntil;
}

/** Walks on, turning at a wall or where the ground ends. */
export function stepAlien(alien: Alien, dt: number, now: number, level: Level): void {
  if (!isHere(alien, now)) return;
  if (alien.awayUntil !== 0) {
    alien.x = alien.home.x;
    alien.y = alien.home.y;
    alien.awayUntil = 0;
  }
  const next = alien.x + alien.dir * ALIEN_SPEED * dt;
  const ahead = alien.dir > 0 ? Math.floor(next + ALIEN_W) : Math.floor(next);
  const row = Math.round(alien.y);
  const feet = Math.round(alien.y + ALIEN_H);
  if (solidAt(level, ahead, row) || !standable(level, ahead, feet)) {
    alien.dir = alien.dir > 0 ? -1 : 1;
    return;
  }
  alien.x = next;
}

/** What touching an alien did: "stomp" (landed on it), "bump" (walked into it) or null (not touching). `feetBefore`
 *  is where the astronaut's feet were before this step. */
export function touch(hero: Hero, feetBefore: number, alien: Alien, now: number): "stomp" | "bump" | null {
  if (!isHere(alien, now)) return null;
  const overlaps = hero.x < alien.x + ALIEN_W && hero.x + HERO_W > alien.x && hero.y < alien.y + ALIEN_H && hero.y + HERO_H > alien.y;
  if (!overlaps) return null;
  if (hero.vy >= 0 && feetBefore <= alien.y + STOMP_REACH) return "stomp";
  return now < hero.bumpedUntil ? null : "bump";
}

/** Sends a stomped alien back to its portal for a while. */
export function whoosh(alien: Alien, now: number): void {
  alien.awayUntil = now + ALIEN_AWAY_MS;
}
