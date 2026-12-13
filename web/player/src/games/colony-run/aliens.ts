// The aliens that patrol a Colony Run level (PG0, scope-platform-game.md §3.1): each walks its platform, turning at
// a wall or an edge. Jumped on from above, it whooshes back to its portal (it never dies) and comes back after a
// while; touched from the side, it bumps the astronaut back (from PG2A that costs a heart, in world.ts). PG2A: some
// take 2 or 3 hits (a jump on top or a spin is 1, a zoom down 2); a hit that leaves one standing makes it flash.
import { HERO_H, HERO_W, type Hero, spinning } from "./hero";
import { type AlienCell, type Level, solidAt, standable } from "./level";

export const ALIEN_W = 0.8;
export const ALIEN_H = 0.8;
/** Tiles a second. */
export const ALIEN_SPEED = 1.5;
/** How long a whooshed alien is away before it comes back to where it started (ms). */
export const ALIEN_AWAY_MS = 4000;
/** The astronaut's feet within this much of the alien's top, falling, counts as landing on it. */
const STOMP_REACH = 0.35;
/** A spin reaches this far beyond the astronaut's box, across and up or down (tiles). */
export const SPIN_REACH = 0.6;
const SPIN_REACH_UP = 0.3;
/** After a hit that leaves it standing, an alien flashes and cannot be hit again for this long (ms). */
export const HURT_MS = 600;

export interface Alien {
  x: number;
  y: number;
  dir: 1 | -1;
  /** Gone until this time (the `now` clock), else 0. */
  awayUntil: number;
  readonly home: { readonly x: number; readonly y: number };
  /** How many hits it takes, and how many are left (PG2A). */
  readonly hits: number;
  hitsLeft: number;
  /** Flashing after a hit until this time, else 0. */
  hurtUntil: number;
}

export function alienAt(cell: AlienCell): Alien {
  const x = cell.col + (1 - ALIEN_W) / 2;
  const y = cell.row + 1 - ALIEN_H;
  return { x, y, dir: -1, awayUntil: 0, home: { x, y }, hits: cell.hits, hitsLeft: cell.hits, hurtUntil: 0 };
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

/** What touching an alien did: "stomp" (landed on it), "spin" (the astronaut's spin reached it), "bump" (walked into
 *  it) or null (not touching, or nothing to do). `feetBefore` is where the astronaut's feet were before this step. */
export function touch(hero: Hero, feetBefore: number, alien: Alien, now: number): "stomp" | "spin" | "bump" | null {
  if (!isHere(alien, now)) return null;
  const hurt = now < alien.hurtUntil;
  if (spinning(hero, now)) {
    const reaches =
      hero.x - SPIN_REACH < alien.x + ALIEN_W &&
      hero.x + HERO_W + SPIN_REACH > alien.x &&
      hero.y - SPIN_REACH_UP < alien.y + ALIEN_H &&
      hero.y + HERO_H + SPIN_REACH_UP > alien.y;
    if (reaches) return hurt ? null : "spin";
  }
  const overlaps = hero.x < alien.x + ALIEN_W && hero.x + HERO_W > alien.x && hero.y < alien.y + ALIEN_H && hero.y + HERO_H > alien.y;
  if (!overlaps) return null;
  if (hero.vy >= 0 && feetBefore <= alien.y + STOMP_REACH) return hurt ? null : "stomp";
  return now < hero.bumpedUntil || hurt ? null : "bump";
}

/** A hit of `damage`: the last one sends it whooshing back to its portal for a while (it comes back whole); one that
 *  leaves it standing makes it flash. True when it went. */
export function hit(alien: Alien, damage: number, now: number): boolean {
  alien.hitsLeft -= damage;
  if (alien.hitsLeft <= 0) {
    whoosh(alien, now);
    return true;
  }
  alien.hurtUntil = now + HURT_MS;
  return false;
}

/** Sends an alien back to its portal for a while; it comes back whole. */
export function whoosh(alien: Alien, now: number): void {
  alien.awayUntil = now + ALIEN_AWAY_MS;
  alien.hitsLeft = alien.hits;
  alien.hurtUntil = 0;
}
