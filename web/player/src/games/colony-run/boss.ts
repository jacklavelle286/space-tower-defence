// A world's boss (PG3, scope-platform-game.md §3.2): the boss walks to and fro across its arena behind a shield, and
// hops or charges now and then. Each question asked at a shield crystal weakens the shield; with it down, three jumps
// on the boss beat it, and the airlock opens. Plain functions in tiles and seconds, as the astronaut's are (hero.ts).
// World 1's boss is Queen Bubbla, whose shield is her bubble (PG3); World 2's is Clank, his armour plates (PG6);
// World 3's is the Great Glorp, his armour and then his bubble (PG7). Each moves its own way (`MOVES`).
import { DEFAULT_FEEL } from "./feel";
import type { Hero } from "./hero";
import { type Cell, type Level, solidAt } from "./level";

export const BOSSES = ["bubbla", "clank", "glorp"] as const;
export type BossKind = (typeof BOSSES)[number];

export function isBoss(kind: string): kind is BossKind {
  return (BOSSES as readonly string[]).includes(kind);
}

/** How a boss moves [ASSUMPTION: to tune on the TV]: its box (tiles), its walk (tiles a second, and how much faster
 *  for each jump it has taken), how high it hops and how often (0: never), and its charge (0: never): how often, the
 *  warning before it (it stands and shakes), and how fast it runs until a wall stops it. */
export interface BossMoves {
  readonly w: number;
  readonly h: number;
  readonly speed: number;
  readonly speedUp: number;
  readonly hop: number;
  readonly hopMs: number;
  readonly chargeMs: number;
  readonly warnMs: number;
  readonly chargeSpeed: number;
}

export const MOVES: Readonly<Record<BossKind, BossMoves>> = {
  // Queen Bubbla walks and hops, waving her wand.
  bubbla: { w: 2.2, h: 2.4, speed: 1.6, speedUp: 0.5, hop: 1.2, hopMs: 2600, chargeMs: 0, warnMs: 0, chargeSpeed: 0 },
  // Clank, the armoured turtle, plods, and every so often shakes and charges across the arena.
  clank: { w: 2.8, h: 2.2, speed: 1.2, speedUp: 0.4, hop: 0, hopMs: 0, chargeMs: 3600, warnMs: 700, chargeSpeed: 4.5 },
  // The Great Glorp, the last boss: quicker, hops higher, and charges too.
  glorp: { w: 2.4, h: 2.6, speed: 1.8, speedUp: 0.5, hop: 1.5, hopMs: 2400, chargeMs: 4800, warnMs: 600, chargeSpeed: 4 },
};

/** Questions to take the shield down, and jumps on the boss after that (scope §3.2: "about 3", "three jumps"). */
export const SHIELD = 3;
export const BOSS_HITS = 3;
/** Hops and charges come this much sooner for each jump it has taken (ms). */
export const SOONER_MS = 500;
/** After a jump on it, it flashes this long and cannot be jumped on again (ms). */
export const BOSS_HURT_MS = 1200;
/** Beaten, it shrinks away for this long (ms) before it is gone. */
export const BEATEN_MS = 1500;
/** How high the astronaut bounces off the boss (tiles): off the shield, and off the boss itself. */
export const SHIELD_BOUNCE = 1.6;
export const HIT_BOUNCE = 2.6;
/** Landed on from above: the feet at most this far into the boss (tiles), as an alien's stomp (aliens.ts). */
const STOMP_REACH = 0.6;
/** The wand (or a stamp) shows this long after a hop (ms; the scene's picture). */
export const WAND_MS = 700;

const GRAVITY = DEFAULT_FEEL.gravity;
const MAX_FALL = DEFAULT_FEEL.maxFall;

export interface Boss {
  readonly kind: BossKind;
  /** Its box, tiles (from `MOVES`). */
  readonly w: number;
  readonly h: number;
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
  /** What it is doing: walking; standing and shaking before a charge (until `modeUntil`); charging. */
  mode: "walk" | "warn" | "charge";
  modeUntil: number;
  nextCharge: number;
  /** When it was beaten (null: not yet). */
  beatenAt: number | null;
}

/** The boss standing on its cell, facing the astronaut's start (to the left). */
export function bossAt(kind: BossKind, cell: Cell, now = 0): Boss {
  const m = MOVES[kind];
  return {
    kind,
    w: m.w,
    h: m.h,
    x: cell.col + 0.5 - m.w / 2,
    y: cell.row + 1 - m.h,
    vy: 0,
    facing: -1,
    onGround: true,
    shield: SHIELD,
    hits: BOSS_HITS,
    hurtUntil: 0,
    nextHop: m.hop > 0 ? now + m.hopMs : Number.POSITIVE_INFINITY,
    wandUntil: 0,
    mode: "walk",
    modeUntil: 0,
    nextCharge: m.chargeMs > 0 ? now + m.chargeMs : Number.POSITIVE_INFINITY,
    beatenAt: null,
  };
}

export const beaten = (boss: Boss): boolean => boss.beatenAt !== null;
/** Gone from the arena: beaten, and done shrinking away. */
export const gone = (boss: Boss, now: number): boolean => boss.beatenAt !== null && now - boss.beatenAt >= BEATEN_MS;
export const shieldUp = (boss: Boss): boolean => boss.shield > 0;
export const hurt = (boss: Boss, now: number): boolean => now < boss.hurtUntil;

/** How fast it walks (or charges) now. */
export function bossSpeed(boss: Boss): number {
  const m = MOVES[boss.kind];
  if (boss.mode === "warn") return 0;
  if (boss.mode === "charge") return m.chargeSpeed;
  return m.speed + m.speedUp * (BOSS_HITS - boss.hits);
}

/** Any solid cell in a box of the boss's size at (x, y). */
function blocked(boss: Boss, level: Level, x: number, y: number): boolean {
  for (let col = Math.floor(x); col < Math.ceil(x + boss.w); col += 1) {
    for (let row = Math.floor(y); row < Math.ceil(y + boss.h); row += 1) if (solidAt(level, col, row)) return true;
  }
  return false;
}

/** One step of `dt` seconds: it walks, turning at a wall or the edge of a drop, falls, lands, and hops or charges when
 *  due (a charge after its warning, until a wall stops it). Ground only: it falls through walkways, and a ledge as high
 *  as itself is a wall. */
export function stepBoss(boss: Boss, dt: number, now: number, level: Level): { hopped: boolean; warned: boolean; charged: boolean } {
  const said = { hopped: false, warned: false, charged: false };
  if (beaten(boss)) return said;
  const m = MOVES[boss.kind];
  const sooner = SOONER_MS * (BOSS_HITS - boss.hits);
  if (boss.mode === "walk" && boss.onGround && now >= boss.nextCharge) {
    boss.mode = "warn";
    boss.modeUntil = now + m.warnMs;
    said.warned = true;
  } else if (boss.mode === "warn" && now >= boss.modeUntil) {
    boss.mode = "charge";
    said.charged = true;
  } else if (boss.mode === "walk" && boss.onGround && now >= boss.nextHop) {
    boss.vy = -Math.sqrt(2 * GRAVITY * m.hop);
    boss.onGround = false;
    boss.nextHop = now + m.hopMs - sooner;
    boss.wandUntil = now + WAND_MS;
    said.hopped = true;
  }
  // Across: a wall ahead turns it (and ends a charge); so does the edge of a drop, when on the ground.
  const ahead = boss.x + boss.facing * bossSpeed(boss) * dt;
  const edgeCol = Math.floor(boss.facing === 1 ? ahead + boss.w : ahead);
  const drop = boss.onGround && !solidAt(level, edgeCol, Math.round(boss.y + boss.h));
  if (blocked(boss, level, ahead, boss.y) || drop) {
    boss.facing = boss.facing === 1 ? -1 : 1;
    if (boss.mode === "charge") {
      boss.mode = "walk";
      boss.nextCharge = now + m.chargeMs - sooner;
      boss.wandUntil = now + WAND_MS;
    }
  } else boss.x = ahead;
  // Down (or up, hopping).
  boss.vy = Math.min(boss.vy + GRAVITY * dt, MAX_FALL);
  const y = boss.y + boss.vy * dt;
  if (boss.vy > 0 && blocked(boss, level, boss.x, y)) {
    boss.y = Math.ceil(y + boss.h) - 1 - boss.h;
    boss.vy = 0;
    boss.onGround = true;
  } else if (boss.vy < 0 && blocked(boss, level, boss.x, y)) {
    boss.vy = 0;
  } else {
    boss.y = y;
    boss.onGround = false;
  }
  return said;
}

/** The astronaut meeting the boss: landed on from above (a "stomp", with gravity the right way up), or touched any
 *  other way (a "bump"; nothing while the astronaut flashes from a bump, or once the boss is beaten). */
export function touchBoss(hero: Hero, feetBefore: number, boss: Boss, now: number): "stomp" | "bump" | null {
  if (beaten(boss)) return null;
  const overlaps = hero.x < boss.x + boss.w && hero.x + hero.w > boss.x && hero.y < boss.y + boss.h && hero.y + hero.h > boss.y;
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
