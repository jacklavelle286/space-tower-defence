// PG4B's moving power-ups (scope §3.6): the rocket pack, moon boots, comet dash, shrink ray, mega suit and gravity
// boots, and the level pieces they need (tunnels, secret rooms, ceiling rails).
import { describe, expect, it } from "vitest";
import { isHere } from "./aliens";
import { DEFAULT_FEEL } from "./feel";
import { DASH_MS, DASH_SPEED, HERO_H, HERO_W, heroAt, JumpTiming, MEGA, type Moves, NO_MOVES, resize, ROCKET_HEIGHT, SMALL, stepHero } from "./hero";
import { parseLevel, solidAt } from "./level";
import { type PowerKind } from "./powers";
import { FLIP_MS, MEGA_MS, SHOCK_REACH, STEP, World, type WorldEvent } from "./world";

const W = 40;
const sky = (n: number) => Array.from({ length: n }, () => ".".repeat(W));
const ground = "#".repeat(W);
/** A row of `W` with `text` from column `at`. */
const row = (text: string, at = 0) => (".".repeat(at) + text + ".".repeat(W)).slice(0, W);
/** Open ground: the astronaut stands on row 8. */
const flat = (stand: string, under = ground) => [...sky(8), stand, under, ground];

function run(world: World, seconds: number, at: (t: number) => Moves = () => NO_MOVES, each?: () => void): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let i = 0; i < seconds * 120; i += 1) {
    each?.();
    events.push(...world.step(at(i * STEP)));
  }
  return events;
}

const kinds = (events: readonly WorldEvent[]) => events.map((e) => e.kind);
const tapFire = (world: World) => [...world.step({ ...NO_MOVES, sprint: true }), ...world.step(NO_MOVES)];
const jump: Moves = { left: false, right: false, jump: true };
const right: Moves = { left: false, right: true, jump: false };

/** A world of these rows with player 1 standing at `col` on row 8 facing right, holding `power`. */
function holding(power: PowerKind | null, rows: string[], col = 5): World {
  // A start up in the sky's far corner, if the rows have none (the astronaut is put where it plays).
  const start = rows.some((r) => r.includes("S")) ? rows : [rows[0]?.slice(0, -1) + "S", ...rows.slice(1)];
  const world = new World(parseLevel(start));
  world.placeAt(col, 8);
  world.hero.facing = 1;
  world.give(power);
  world.step(NO_MOVES);
  return world;
}

/** The highest the astronaut's feet go (tiles above where they started) over `seconds` of these moves. */
function peak(world: World, seconds: number, at: (t: number) => Moves): number {
  const from = world.hero.y + world.hero.h;
  let best = 0;
  run(world, seconds, at, () => {
    best = Math.max(best, from - (world.hero.y + world.hero.h));
  });
  return best;
}

describe("the level pieces (PG4B)", () => {
  it("reads tunnels, secret rooms and ceiling rails; a tunnel and a rail are solid to everything but a shrunk astronaut", () => {
    const level = parseLevel([row("TTT"), row(""), row("S..t::.::"), row("####:O##"), ground]);
    expect(solidAt(level, 0, 0)).toBe(true);
    expect(solidAt(level, 3, 2)).toBe(true);
    expect(solidAt(level, 4, 2)).toBe(false);
    // The room's cells joined side by side and up and down are one room, its oxygen bubble in it; a : apart is another.
    expect(level.secrets.map((r) => [...r].sort())).toEqual([["4,2", "4,3", "5,2", "5,3"], ["7,2", "8,2"]]);
    expect(() => parseLevel(["..T.", "..G.", "S..E", "####"])).toThrow(/ground above it/u);
  });

  it("a shrunk astronaut walks through a tunnel; its own size, it is stopped at the tunnel's mouth", () => {
    const rows = flat(row("tttt", 8));
    const big = holding(null, rows, 3);
    run(big, 2, () => right);
    expect(big.hero.x + big.hero.w).toBeLessThanOrEqual(8 + 1e-6);
    const small = holding("shrink", rows, 3);
    expect(small.hero.w).toBeCloseTo(HERO_W * SMALL);
    run(small, 3, () => right);
    expect(small.hero.x).toBeGreaterThan(12);
  });

  it("a secret room shows itself the first time an astronaut steps into it, once", () => {
    const world = holding("shrink", [...sky(8), row("t::::#", 8), row("#:O::#", 8).replace(/^\.{8}/u, "#".repeat(8)), ground], 3);
    const events = run(world, 3, () => right);
    expect(events.filter((e) => e.kind === "secret")).toEqual([{ kind: "secret", index: 0 }]);
    expect(world.secretsFound).toEqual([true]);
  });
});

describe("the rocket pack (PG4B)", () => {
  it("a shake blasts the astronaut about 5 tiles straight up, spinning, once until it lands", () => {
    const world = holding("rocket", flat(row("")));
    const rose = peak(world, 1.5, (t) => ({ ...NO_MOVES, spin: t < 0.05 }));
    expect(rose).toBeGreaterThan(ROCKET_HEIGHT - 0.4);
    expect(rose).toBeLessThan(ROCKET_HEIGHT + 0.6);
    // In the air a second shake is only a spin.
    const again = holding("rocket", flat(row("")));
    const events = run(again, 0.3, (t) => ({ ...NO_MOVES, spin: t < 0.05 || (t > 0.2 && t < 0.25) }));
    expect(kinds(events).filter((k) => k === "rocket")).toHaveLength(1);
  });

  it("jump held after the blast floats it down slowly", () => {
    const time = (held: boolean) => {
      const world = holding("rocket", flat(row("")));
      let t = 0;
      world.step({ ...NO_MOVES, spin: true });
      do {
        world.step({ ...NO_MOVES, jump: held });
        t += STEP;
      } while (!world.hero.onGround && t < 10);
      return t;
    };
    expect(time(true)).toBeGreaterThan(time(false) * 1.5);
  });

  it("without it, a shake is a spin", () => {
    const world = holding(null, flat(row("")));
    expect(kinds(world.step({ ...NO_MOVES, spin: true }))).toContain("spun");
  });
});

describe("the moon boots (PG4B)", () => {
  it("jump half as high again", () => {
    const plain = peak(holding(null, flat(row(""))), 1.5, () => jump);
    const boots = peak(holding("boots", flat(row(""))), 1.5, () => jump);
    expect(boots / plain).toBeGreaterThan(1.4);
    expect(boots / plain).toBeLessThan(1.6);
  });

  it("landing from a jump sends a shockwave that hits every alien within 2 tiles, and no further", () => {
    const world = holding("boots", flat(row("..a......a", 5)), 5);
    const [near, far] = world.aliens;
    if (near === undefined || far === undefined) throw new Error("two aliens");
    const pins = [near, far].map((a) => ({ a, x: a.x, y: a.y }));
    const events = run(world, 1.2, (t) => ({ ...NO_MOVES, jump: t < 0.1 }), () => {
      for (const p of pins) Object.assign(p.a, { x: p.x, y: p.y });
    });
    expect(events).toContainEqual({ kind: "shockwave", hits: 1 });
    expect(near.x - (world.hero.x + world.hero.w / 2)).toBeLessThan(SHOCK_REACH);
    expect(isHere(near, world.clock)).toBe(false);
    expect(isHere(far, world.clock)).toBe(true);
  });

  it("walking off a ledge is no shockwave", () => {
    const world = holding("boots", [...sky(8), row(""), row("#####"), row(""), ground], 2);
    const events = run(world, 1.5, () => right);
    expect(kinds(events)).toContain("landed");
    expect(kinds(events)).not.toContain("shockwave");
  });
});

describe("the comet dash (PG4B)", () => {
  it("a tap of sprint dashes about 4 tiles ahead, fast, with no fall; once a second", () => {
    const world = holding("dash", flat(row("")));
    const x = world.hero.x;
    expect(kinds(tapFire(world))).toContain("dashed");
    run(world, DASH_MS / 1000);
    expect(world.hero.x - x).toBeGreaterThan(((DASH_SPEED * DASH_MS) / 1000) * 0.85);
    expect(kinds(tapFire(world))).not.toContain("dashed");
    run(world, 1);
    expect(kinds(tapFire(world))).toContain("dashed");
  });

  it("goes through an alien (a hit, once, and no bump) and breaks a cracked rock in its way", () => {
    const world = holding("dash", flat(row("..3.o", 5)), 5);
    const alien = world.aliens[0];
    if (alien === undefined) throw new Error("an alien");
    const events = [...tapFire(world), ...run(world, 0.4)];
    expect(events.filter((e) => e.kind === "rammed")).toEqual([{ kind: "rammed", gone: false }]);
    expect(alien.hitsLeft).toBe(2);
    expect(kinds(events)).not.toContain("bump");
    expect(world.hearts).toBe(3);
    expect(kinds(events)).toContain("broke");
    expect(world.level.broken.has("9,8")).toBe(true);
  });
});

describe("the shrink ray (PG4B)", () => {
  it("makes the astronaut half its size, feet where they were; a bump takes it and the astronaut is its own size again", () => {
    const world = holding("shrink", flat(row("")));
    expect(world.hero.w).toBeCloseTo(HERO_W * SMALL);
    expect(world.hero.y + world.hero.h).toBeCloseTo(9);
    world.give(null);
    world.step(NO_MOVES);
    expect(world.hero.w).toBeCloseTo(HERO_W);
    expect(world.hero.y + world.hero.h).toBeCloseTo(9);
  });

  it("in a tunnel it stays small until there is room", () => {
    const world = holding("shrink", flat(row("tttt", 8)), 3);
    run(world, 3, () => right, () => {
      if (world.hero.x > 9 && world.hero.x < 10 && world.players[0]?.power === "shrink") world.give(null);
    });
    expect(world.players[0]?.power).toBe(null);
    expect(world.hero.x).toBeGreaterThan(12);
    expect(world.hero.w).toBeCloseTo(HERO_W);
  });
});

describe("the mega suit (PG4B)", () => {
  it("three times the size for 10 s, sending every alien it meets back to its portal and breaking rocks; then gone", () => {
    const world = holding("mega", flat(row("....a...o", 5)), 3);
    expect(world.hero.w).toBeCloseTo(HERO_W * MEGA);
    expect(world.hero.h).toBeCloseTo(HERO_H * MEGA);
    const events = run(world, 2, () => right);
    expect(events).toContainEqual({ kind: "rammed", gone: true });
    expect(kinds(events)).not.toContain("bump");
    expect(world.level.broken.has("13,8")).toBe(true);
    const later = run(world, MEGA_MS / 1000);
    expect(later).toContainEqual({ kind: "wornOff", power: "mega" });
    expect(world.players[0]?.power).toBe(null);
    run(world, 0.1);
    expect(world.hero.w).toBeCloseTo(HERO_W);
  });

  it("under a low ceiling it waits to grow, and its time starts once grown", () => {
    const world = holding("mega", [...sky(6), row("#####"), row(""), row(""), ground], 1);
    expect(world.hero.w).toBeCloseTo(HERO_W);
    run(world, 1, () => right);
    expect(world.hero.w).toBeCloseTo(HERO_W * MEGA);
    expect(world.players[0]?.megaUntil).toBeGreaterThan(world.clock + MEGA_MS - 1000);
  });

  it("resize never puts the box inside solid ground", () => {
    const level = parseLevel([row("#"), row(""), row("S"), ground]);
    const hero = heroAt(0, 2);
    expect(resize(hero, MEGA, level)).toBe(false);
    expect(hero.w).toBeCloseTo(HERO_W);
  });
});

describe("the gravity boots (PG4B)", () => {
  const railed = () => [...sky(2), row("TTTTTTTTTTTTTTTTTTTT"), ...sky(5), row(""), ground, ground];

  it("a tap of sprint turns gravity over: the astronaut falls up onto the rail, runs along it, and a tap brings it down", () => {
    const world = holding("gravity", railed());
    expect(kinds(tapFire(world))).toContain("flipped");
    run(world, 1.5);
    expect(world.hero.gravity).toBe(-1);
    expect(world.hero.onGround).toBe(true);
    expect(world.hero.y).toBeCloseTo(3);
    const x = world.hero.x;
    run(world, 0.5, () => right);
    expect(world.hero.x).toBeGreaterThan(x + 1);
    expect(world.hero.y).toBeCloseTo(3);
    expect(kinds(tapFire(world))).toContain("righted");
    run(world, 1.5);
    expect(world.hero.gravity).toBe(1);
    expect(world.hero.y + world.hero.h).toBeCloseTo(9);
  });

  it("a jump upside down goes down, away from the rail, and comes back to it", () => {
    const world = holding("gravity", railed());
    tapFire(world);
    run(world, 1.5);
    let lowest = 0;
    run(world, 1, (t) => ({ ...NO_MOVES, jump: t < 0.3 }), () => {
      lowest = Math.max(lowest, world.hero.y - 3);
    });
    expect(lowest).toBeGreaterThan(2);
    expect(world.hero.onGround).toBe(true);
    expect(world.hero.y).toBeCloseTo(3);
  });

  it("gravity comes back after 8 s, or when the boots are lost", () => {
    const world = holding("gravity", railed());
    tapFire(world);
    run(world, FLIP_MS / 1000 - 0.5);
    expect(world.hero.gravity).toBe(-1);
    expect(kinds(run(world, 1))).toContain("righted");
    expect(world.hero.gravity).toBe(1);
    tapFire(world);
    run(world, 1);
    world.give(null);
    world.step(NO_MOVES);
    expect(world.hero.gravity).toBe(1);
  });

  it("with nothing overhead the astronaut goes out of the top, comes back the right way up and falls back", () => {
    const world = holding("gravity", flat(row("")));
    tapFire(world);
    const events = run(world, 4);
    expect(kinds(events)).toContain("righted");
    expect(world.hero.gravity).toBe(1);
    expect(world.hero.onGround).toBe(true);
  });

  it("stepHero alone: gravity over pulls up, and a solid cell's underside is ground", () => {
    const level = parseLevel([row("#####"), row(""), row(""), row("S"), ground]);
    const hero = { ...heroAt(1, 3), gravity: -1 as const };
    const timing = new JumpTiming();
    for (let i = 0, now = 0; i < 240; i += 1, now += STEP * 1000) stepHero(hero, NO_MOVES, STEP, now, level, DEFAULT_FEEL, timing);
    expect(hero.onGround).toBe(true);
    expect(hero.y).toBeCloseTo(1);
  });
});

describe("power-ups and two players (PG4B)", () => {
  it("each astronaut's moving power-up is its own", () => {
    const world = holding("shrink", flat(row("")));
    world.join();
    world.step(NO_MOVES);
    expect(world.players[0]?.hero.w).toBeCloseTo(HERO_W * SMALL);
    expect(world.players[1]?.hero.w).toBeCloseTo(HERO_W);
  });

  it("an alien bumps a shrunk astronaut: the power-up goes, not a heart", () => {
    const world = holding("shrink", flat(row(".....a", 5)), 5);
    const events = run(world, 2, () => right);
    expect(events).toContainEqual({ kind: "powerLost", power: "shrink" });
    expect(world.hearts).toBe(3);
  });
});
