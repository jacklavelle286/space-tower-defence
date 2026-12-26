// A world's boss (PG3, scope-platform-game.md §3.2): the boss walks to and fro across its arena and hops now and then,
// behind a shield. Each question asked at a shield crystal weakens the shield; with it down, three jumps on the boss
// beat it, and the airlock opens. Plain functions in tiles and seconds, as the astronaut's are (hero.ts). World 1's boss
// is Queen Bubbla, whose shield is her bubble (full, then thin, then popped).
import { DEFAULT_FEEL } from "./feel";
import type { Hero } from "./hero";
import { type Cell, type Level, solidAt } from "./level";

export const BOSSES = ["bubbla"] as const;
export type BossKind = (typeof BOSSES)[number];

export function isBoss(kind: string): kind is BossKind {
  return (BOSSES as readonly string[]).includes(kind);
}

/** The boss's box, tiles. */
export const BOSS_W = 2.2;
export const BOSS_H = 2.4;
/** Questions to take the shield down, and jumps on the boss after that (scope §3.2: "about 3", "three jumps"). */
export const SHIELD = 3;
export const BOSS_HITS = 3;
/** Its walk (tiles a second), a little faster for each jump it has taken [ASSUMPTION: to tune on the TV]. */
export const BOSS_SPEED = 1.6;
export const BOSS_SPEED_UP = 0.5;
/** How high it hops (tiles), and how often (ms), more often for each jump taken [ASSUMPTION]. */
export const BOSS_HOP = 1.2;
export const HOP_MS = 2600;
export const HOP_FASTER_MS = 500;
/** After a jump on it, it flashes this long and cannot be jumped on again (ms). */
export const BOSS_HURT_MS = 1200;
/** Beaten, it shrinks away for this long (ms) before it is gone. */
export const BEATEN_MS = 1500;
/** How high the astronaut bounces off the boss (tiles): off the shield, and off the boss itself. */
export const SHIELD_BOUNCE = 1.6;
export const HIT_BOUNCE = 2.6;
/** Landed on from above: the feet at most this far into the boss (tiles), as an alien's stomp (aliens.ts). */
const STOMP_REACH = 0.6;
/** The wand waves this long after a hop (ms; the scene's picture). */
export const WAND_MS = 700;

const GRAVITY = DEFAULT_FEEL.gravity;
const MAX_FALL = DEFAULT_FEEL.maxFall;

export interface Boss {
  readonly kind: BossKind;
  x: number;
  y: number;
  vy: number;
  facing: 1 | -1;
  onGround: boolean;
  /** Questions still to ask before the shield is down. */
  shield: number;
  /** Jumps still to take once it is. */
  hits: number;
  hurtUntil: number;
  nextHop: number;
  wandUntil: number;
  /** When it was beaten (null: not yet). */
  beatenAt: number | null;
}

/** The boss standing on its cell, facing the astronaut's start (to the left). */
export function bossAt(kind: BossKind, cell: Cell, now = 0): Boss {
  return {
    kind,
    x: cell.col + 0.5 - BOSS_W / 2,
    y: cell.row + 1 - BOSS_H,
    vy: 0,
    facing: -1,
    onGround: true,
    shield: SHIELD,
    hits: BOSS_HITS,
    hurtUntil: 0,
    nextHop: now + HOP_MS,
    wandUntil: 0,
    beatenAt: null,
  };
}

export const beaten = (boss: Boss): boolean => boss.beatenAt !== null;
/** Gone from the arena: beaten, and done shrinking away. */
export const gone = (boss: Boss, now: number): boolean => boss.beatenAt !== null && now - boss.beatenAt >= BEATEN_MS;
export const shieldUp = (boss: Boss): boolean => boss.shield > 0;
export const hurt = (boss: Boss, now: number): boolean => now < boss.hurtUntil;

/** How fast it walks now. */
export function bossSpeed(boss: Boss): number {
  return BOSS_SPEED + BOSS_SPEED_UP * (BOSS_HITS - boss.hits);
}

/** Any solid cell in the box's cells. */
function blocked(level: Level, x: number, y: number): boolean {
  for (let col = Math.floor(x); col < Math.ceil(x + BOSS_W); col += 1) {
    for (let row = Math.floor(y); row < Math.ceil(y + BOSS_H); row += 1) if (solidAt(level, col, row)) return true;
  }
  return false;
}

/** One step of `dt` seconds: it walks, turning at a wall or the edge of a drop, falls, lands, and hops when due. Ground
 *  only: it falls through walkways, and a ledge as high as itself is a wall. */
export function stepBoss(boss: Boss, dt: number, now: number, level: Level): { hopped: boolean } {
  if (beaten(boss)) return { hopped: false };
  let hopped = false;
  if (boss.onGround && now >= boss.nextHop) {
    boss.vy = -Math.sqrt(2 * GRAVITY * BOSS_HOP);
    boss.onGround = false;
    boss.nextHop = now + HOP_MS - HOP_FASTER_MS * (BOSS_HITS - boss.hits);
    boss.wandUntil = now + WAND_MS;
    hopped = true;
  }
  // Across: a wall ahead turns it; so does the edge of a drop, when on the ground.
  const ahead = boss.x + boss.facing * bossSpeed(boss) * dt;
  const edgeCol = Math.floor(boss.facing === 1 ? ahead + BOSS_W : ahead);
  const drop = boss.onGround && !solidAt(level, edgeCol, Math.round(boss.y + BOSS_H));
  if (blocked(level, ahead, boss.y) || drop) boss.facing = boss.facing === 1 ? -1 : 1;
  else boss.x = ahead;
  // Down (or up, hopping).
  boss.vy = Math.min(boss.vy + GRAVITY * dt, MAX_FALL);
  const y = boss.y + boss.vy * dt;
  if (boss.vy > 0 && blocked(level, boss.x, y)) {
    boss.y = Math.ceil(y + BOSS_H) - 1 - BOSS_H;
    boss.vy = 0;
    boss.onGround = true;
  } else if (boss.vy < 0 && blocked(level, boss.x, y)) {
    boss.vy = 0;
  } else {
    boss.y = y;
    boss.onGround = false;
  }
  return { hopped };
}

/** The astronaut meeting the boss: landed on from above (a "stomp", with gravity the right way up), or touched any
 *  other way (a "bump"; nothing while the astronaut flashes from a bump, or once the boss is beaten). */
export function touchBoss(hero: Hero, feetBefore: number, boss: Boss, now: number): "stomp" | "bump" | null {
  if (beaten(boss)) return null;
  const overlaps = hero.x < boss.x + BOSS_W && hero.x + hero.w > boss.x && hero.y < boss.y + BOSS_H && hero.y + hero.h > boss.y;
  if (!overlaps) return null;
  if (hero.gravity === 1 && hero.vy >= 0 && feetBefore <= boss.y + STOMP_REACH) return "stomp";
  return now < hero.bumpedUntil ? null : "bump";
}

/** A jump on the boss with its shield down and not flashing: one hit; the last beats it. True when it was a hit. */
export function hitBoss(boss: Boss, now: number): boolean {
  if (beaten(boss) || shieldUp(boss) || hurt(boss, now)) return false;
  boss.hits -= 1;
  boss.hurtUntil = now + BOSS_HURT_MS;
  if (boss.hits <= 0) boss.beatenAt = now;
  return true;
}
