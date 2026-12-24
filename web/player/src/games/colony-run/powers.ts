// PG4A's power-ups (scope-platform-game.md §3.6): the six blasters, the shots they fire, the capsules a supply pod (or a
// right answer at a crystal) gives, and the pods. Plain code in tiles and seconds, as the astronaut's movement; the
// world (world.ts) fires the shots, steps them and says what they hit, and the scene draws them.
//
// [ASSUMPTION: every number here, to tune on the television.]
import { ALIEN_H, ALIEN_W, type Alien } from "./aliens";
import { type Hero } from "./hero";
import { BREAKABLE, breakableAt, type Cell, type Level, solidAt, standable } from "./level";

/** The blasters (PG4A), which fire shots. */
export const BLASTERS = ["plasma", "frost", "bubble", "orbit", "comet", "tractor"] as const;
export type BlasterKind = (typeof BLASTERS)[number];
/** The moving power-ups (PG4B), which change how the astronaut moves (hero.ts's gear). */
export const MOVERS = ["rocket", "boots", "dash", "shrink", "mega", "gravity"] as const;
export type MoverKind = (typeof MOVERS)[number];
/** The protections (PG4C), held on top of a blaster or moving power-up. */
export const PROTECTIONS = ["star", "helmet", "buddy"] as const;
export type ProtectionKind = (typeof PROTECTIONS)[number];
/** Every power-up, in the order a right answer at a crystal gives them. */
export const POWERS = [...BLASTERS, ...MOVERS, ...PROTECTIONS] as const;
export type PowerKind = BlasterKind | MoverKind | ProtectionKind;

export function isPower(s: string): s is PowerKind {
  return (POWERS as readonly string[]).includes(s);
}

export function isBlaster(kind: PowerKind | null): kind is BlasterKind {
  return kind !== null && (BLASTERS as readonly string[]).includes(kind);
}

export function isProtection(kind: PowerKind | null): kind is ProtectionKind {
  return kind !== null && (PROTECTIONS as readonly string[]).includes(kind);
}

export function isMover(kind: PowerKind | null): kind is MoverKind {
  return kind !== null && (MOVERS as readonly string[]).includes(kind);
}

/** Each power-up's colour: the suit's tint, its capsule and shots, and the bar. */
export const POWER_COLOURS: Readonly<Record<PowerKind, number>> = {
  plasma: 0xff8a3d,
  frost: 0x8fe3ff,
  bubble: 0x7ff5e0,
  orbit: 0x8fef6f,
  comet: 0xffc94a,
  tractor: 0xc79bff,
  rocket: 0xff5d73,
  boots: 0xb4b9d6,
  dash: 0xffe066,
  shrink: 0xff9ee8,
  mega: 0x5fd39a,
  gravity: 0x6f8cff,
  star: 0xfff07a,
  helmet: 0xa8f0ff,
  buddy: 0xffa86b,
};

/** How many of an astronaut's shots of each kind can be out at once (the tractor beam's is the alien thrown). */
export const MAX_OUT: Readonly<Record<BlasterKind, number>> = { plasma: 2, frost: 2, bubble: 2, orbit: 1, comet: 1, tractor: 1 };

/** A shot's reach from its middle (tiles); a thrown alien's is its own box. */
export const SHOT_R = 0.22;
/** How long each shot lasts at most (ms). */
export const SHOT_MS: Readonly<Record<BlasterKind, number>> = { plasma: 1600, frost: 1600, bubble: 2500, orbit: 3500, comet: 3000, tractor: 1200 };
/** Plasma and frost balls: across (tiles a second), the pull down, and how high a bounce throws them. */
const BALL_SPEED = { plasma: 9, frost: 8 } as const;
const BALL_PULL = 40;
const BALL_BOUNCE = { plasma: 6, frost: 4.5 } as const;
/** A bubble drifts ahead, slowing, and rises. */
const BUBBLE_SPEED = 4;
const BUBBLE_SLOW = 0.8;
const BUBBLE_RISE = 0.8;
/** The orbit disc flies this far out, then comes back faster, to its thrower. */
export const ORBIT_REACH = 5;
const ORBIT_OUT = 10;
const ORBIT_BACK = 12;
/** The comet is thrown up and ahead, and falls. */
const COMET_ACROSS = 6;
const COMET_UP = 10;
const COMET_PULL = 30;
/** A thrown alien flies straight ahead this fast. */
const THROW_SPEED = 12;
/** The tractor beam reaches an alien ahead this far (tiles, middle to middle), and this far up or down. */
export const TRACTOR_REACH = 6;
const TRACTOR_UP = 3;
/** Hits an alien takes from each shot (a thrown alien sends any it meets back to its portal). */
export const SHOT_DAMAGE: Readonly<Record<BlasterKind, number>> = { plasma: 1, frost: 0, bubble: 0, orbit: 1, comet: 2, tractor: 99 };

export interface Shot {
  readonly id: number;
  readonly kind: BlasterKind;
  readonly owner: 0 | 1;
  /** Its middle, in tiles. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** When it was fired (the world's clock). */
  readonly from: number;
  /** Where it was fired from (the orbit disc turns back ORBIT_REACH from here). */
  readonly fromX: number;
  /** The orbit disc on its way back. */
  back: boolean;
  /** The aliens it has hit on this pass (the orbit disc, comet and a thrown alien hit each once a pass). */
  readonly hit: Set<number>;
  /** A thrown alien: which one (drawn as it). */
  readonly alien: number | null;
  gone: boolean;
}

/** A shot of `kind` fired by `hero`, ahead of it. */
export function fire(kind: BlasterKind, hero: Hero, owner: 0 | 1, id: number, now: number, alien: number | null = null): Shot {
  const way = hero.facing;
  const x = hero.x + hero.w / 2 + way * (hero.w / 2 + 0.1);
  const y = hero.y + hero.h * 0.45;
  const v: Record<BlasterKind, [number, number]> = {
    plasma: [way * BALL_SPEED.plasma, 2],
    frost: [way * BALL_SPEED.frost, 2],
    bubble: [way * BUBBLE_SPEED, -BUBBLE_RISE],
    orbit: [way * ORBIT_OUT, 0],
    comet: [way * COMET_ACROSS, -COMET_UP],
    tractor: [way * THROW_SPEED, 0],
  };
  const [vx, vy] = v[kind];
  return { id, kind, owner, x, y, vx, vy, from: now, fromX: x, back: false, hit: new Set(), alien, gone: false };
}

/** A shot's box (x, y, w, h in tiles). */
export function shotBox(s: Shot): { x: number; y: number; w: number; h: number } {
  const half = s.kind === "tractor" ? ALIEN_W / 2 : SHOT_R;
  const halfH = s.kind === "tractor" ? ALIEN_H / 2 : SHOT_R;
  return { x: s.x - half, y: s.y - halfH, w: half * 2, h: halfH * 2 };
}

export function overlapsAlien(s: Shot, a: Alien): boolean {
  const b = shotBox(s);
  return b.x < a.x + ALIEN_W && b.x + b.w > a.x && b.y < a.y + ALIEN_H && b.y + b.h > a.y;
}

/** One step of a shot: it moves, bounces, turns back or is gone. Says which crumbly or cracked cells it broke. `owner`
 *  is the thrower's astronaut (the orbit disc flies back to it). */
export function stepShot(s: Shot, dt: number, now: number, level: Level, owner: Hero | undefined): Cell[] {
  if (s.gone) return [];
  if (now - s.from >= SHOT_MS[s.kind] || s.y > level.height + 1 || s.x < -1 || s.x > level.width + 1) {
    s.gone = true;
    return [];
  }
  const cellAt = (x: number, y: number): Cell => ({ col: Math.floor(x), row: Math.floor(y) });
  const solid = (c: Cell) => solidAt(level, c.col, c.row);
  switch (s.kind) {
    case "plasma":
    case "frost": {
      s.vy = Math.min(14, s.vy + BALL_PULL * dt);
      s.x += s.vx * dt;
      const ahead = cellAt(s.x + Math.sign(s.vx) * SHOT_R, s.y);
      if (solid(ahead)) {
        s.gone = true;
        // A plasma ball breaks a cracked rock it meets.
        return s.kind === "plasma" && level.rows[ahead.row]?.[ahead.col] === "o" && breakableAt(level, ahead.col, ahead.row) ? [ahead] : [];
      }
      s.y += s.vy * dt;
      const below = cellAt(s.x, s.y + SHOT_R);
      if (s.vy > 0 && standable(level, below.col, below.row)) {
        s.y = below.row - SHOT_R;
        s.vy = -BALL_BOUNCE[s.kind];
      } else if (s.vy < 0 && solid(cellAt(s.x, s.y - SHOT_R))) {
        s.vy = 0;
      }
      return [];
    }
    case "bubble":
    case "tractor": {
      if (s.kind === "bubble") s.vx *= Math.max(0, 1 - BUBBLE_SLOW * dt);
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (solid(cellAt(s.x + Math.sign(s.vx) * SHOT_R, s.y)) || solid(cellAt(s.x, s.y))) s.gone = true;
      return [];
    }
    case "orbit": {
      if (!s.back && (Math.abs(s.x - s.fromX) >= ORBIT_REACH || solid(cellAt(s.x + Math.sign(s.vx) * SHOT_R, s.y)))) {
        s.back = true;
        s.hit.clear();
      }
      if (s.back) {
        if (owner === undefined) {
          s.gone = true;
          return [];
        }
        const tx = owner.x + owner.w / 2;
        const ty = owner.y + owner.h / 2;
        const d = Math.hypot(tx - s.x, ty - s.y);
        if (d <= ORBIT_BACK * dt + 0.3) {
          s.gone = true;
          return [];
        }
        s.vx = ((tx - s.x) / d) * ORBIT_BACK;
        s.vy = ((ty - s.y) / d) * ORBIT_BACK;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      return [];
    }
    case "comet": {
      s.vy = Math.min(16, s.vy + COMET_PULL * dt);
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const at = cellAt(s.x, s.y + (s.vy > 0 ? SHOT_R : 0));
      if (!solid(at)) return [];
      s.gone = true;
      if (!breakableAt(level, at.col, at.row)) return [];
      // Crumbly floor breaks along its run, as under a zoom down; a rock by itself.
      const cells: Cell[] = [at];
      if (level.rows[at.row]?.[at.col] === "%") {
        for (const way of [-1, 1]) {
          for (let c = at.col + way; level.rows[at.row]?.[c] === "%" && breakableAt(level, c, at.row); c += way) cells.push({ col: c, row: at.row });
        }
      }
      return cells.filter((c) => BREAKABLE.has(level.rows[c.row]?.[c.col] ?? "."));
    }
  }
}

/** The alien the tractor beam lifts on a tap of fire: the nearest one walking about ahead of the astronaut, within
 *  reach; or null. `canLift` says which can be. */
export function tractorTarget(hero: Hero, aliens: readonly Alien[], canLift: (i: number) => boolean): number | null {
  const mx = hero.x + hero.w / 2;
  const my = hero.y + hero.h / 2;
  let best: number | null = null;
  let nearest = Number.POSITIVE_INFINITY;
  aliens.forEach((a, i) => {
    if (!canLift(i)) return;
    const dx = (a.x + ALIEN_W / 2 - mx) * hero.facing;
    const dy = a.y + ALIEN_H / 2 - my;
    if (dx < -0.3 || dx > TRACTOR_REACH || Math.abs(dy) > TRACTOR_UP) return;
    const d = Math.hypot(dx, dy);
    if (d < nearest) {
      nearest = d;
      best = i;
    }
  });
  return best;
}

/** A power-up capsule: popped up out of a pod, it slides off the way the astronaut faced and comes to rest on the
 *  ground below; dropped by a right answer, it pops up over the astronaut's head and falls back. It waits there until
 *  touched. */
export interface Capsule {
  readonly id: number;
  readonly kind: PowerKind;
  /** Its middle, in tiles. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Where it began (it stops sliding once it has come down below here). */
  readonly fromY: number;
  taken: boolean;
}

/** A capsule's reach from its middle (tiles). */
export const CAPSULE_R = 0.35;
const CAPSULE_PULL = 20;
/** A capsule pops up out of its pod this fast (tiles a second), and slides off it this fast. */
export const CAPSULE_POP = 6;
export const CAPSULE_SLIDE = 2.2;

export function stepCapsule(c: Capsule, dt: number, level: Level): void {
  if (c.taken) return;
  if (c.vx !== 0) {
    const x = c.x + c.vx * dt;
    // A wall turns it round.
    if (solidAt(level, Math.floor(x + Math.sign(c.vx) * CAPSULE_R), Math.floor(c.y))) c.vx = -c.vx;
    else c.x = x;
  }
  c.vy = Math.min(6, c.vy + CAPSULE_PULL * dt);
  c.y += c.vy * dt;
  const row = Math.floor(c.y + CAPSULE_R);
  if (c.vy > 0 && standable(level, Math.floor(c.x), row)) {
    c.y = row - CAPSULE_R;
    c.vy = 0;
    // Come down off its pod onto the ground: it stays there.
    if (c.y > c.fromY + 0.5) c.vx = 0;
  }
  if (c.y > level.height + 1) c.taken = true;
}

export function touchesCapsule(hero: Hero, c: Capsule): boolean {
  return !c.taken && hero.x - CAPSULE_R < c.x && hero.x + hero.w + CAPSULE_R > c.x && hero.y - CAPSULE_R < c.y && hero.y + hero.h + CAPSULE_R > c.y;
}

/** A supply pod: where it is, what it holds, and whether it still holds it. */
export interface Pod {
  readonly cell: Cell;
  readonly kind: PowerKind;
  full: boolean;
}

/** The pods of a level, given what each holds in turn (the list repeats when it is shorter). */
export function podsOf(cells: readonly Cell[], kinds: readonly PowerKind[]): Pod[] {
  const list = kinds.length > 0 ? kinds : BLASTERS;
  return cells.map((cell, i) => ({ cell, kind: list[i % list.length] as PowerKind, full: true }));
}
