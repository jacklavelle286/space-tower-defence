// PG4C's protections (scope §3.6): the star shield, the bubble helmet and the satellite buddy, held on top of a
// blaster or moving power-up.
import { describe, expect, it } from "vitest";
import { isHere } from "./aliens";
import { type Moves, NO_MOVES, STAR_RUN } from "./hero";
import { parseLevel } from "./level";
import { type PowerKind, POWERS } from "./powers";
import { BUDDY_MS, GUARD_MS, HEARTS, STEP, World, type WorldEvent } from "./world";

const W = 40;
const sky = (n: number) => Array.from({ length: n }, () => ".".repeat(W));
const ground = "#".repeat(W);
const row = (text: string, at = 0) => (".".repeat(at) + text + ".".repeat(W)).slice(0, W);
const flat = (stand: string) => [...sky(8), stand, ground, ground];

function run(world: World, seconds: number, at: (t: number) => Moves = () => NO_MOVES, each?: () => void): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let i = 0; i < seconds * 120; i += 1) {
    each?.();
    events.push(...world.step(at(i * STEP)));
  }
  return events;
}

const right: Moves = { left: false, right: true, jump: false };

/** A world of this row with player 1 standing at `col` facing right, given each of `powers`. */
function holding(powers: PowerKind[], stand: string, col = 5): World {
  const rows = flat(stand);
  const start = rows.some((r) => r.includes("S")) ? rows : [rows[0]?.slice(0, -1) + "S", ...rows.slice(1)];
  const world = new World(parseLevel(start));
  world.placeAt(col, 8);
  world.hero.facing = 1;
  for (const p of powers) world.give(p);
  return world;
}

/** Keeps every alien where it is (they would walk off). */
const pinAll = (world: World) => {
  const at = world.aliens.map((a) => ({ a, x: a.x, y: a.y }));
  return () => {
    for (const p of at) if (isHere(p.a, world.clock)) Object.assign(p.a, { x: p.x, y: p.y });
  };
};

describe("the protections (PG4C)", () => {
  it("are held on top of a power-up: taking one keeps the power-up, and a new one replaces the last", () => {
    const world = holding(["plasma", "helmet"], row(""));
    expect(world.players[0]?.power).toBe("plasma");
    expect(world.players[0]?.guard).toBe("helmet");
    world.give("buddy");
    expect(world.players[0]?.guard).toBe("buddy");
    expect(world.players[0]?.power).toBe("plasma");
  });

  it("a capsule of one gives it, said as guardUp; a right answer at a crystal drops all fifteen in turn", () => {
    const world = holding([], row(""));
    const given: (PowerKind | null)[] = [];
    for (let i = 0; i < POWERS.length; i += 1) given.push(world.dropPower(0));
    expect(given).toEqual([...POWERS]);
    const fresh = holding(["comet"], row(""));
    for (let i = 0; i < 13; i += 1) fresh.dropPower(0);
    const events = run(fresh, 1);
    expect(events).toContainEqual({ kind: "guardUp", guard: "star" });
    expect(fresh.players[0]?.guard).toBe("star");
  });
});

describe("the star shield (PG4C)", () => {
  it("for 8 s every alien touched goes back to its portal, nothing hurts, and the run is faster; then it wears off", () => {
    const world = holding(["star"], row("....a", 5));
    const events = run(world, 1.5, () => right);
    expect(events).toContainEqual({ kind: "rammed", gone: true });
    expect(events.map((e) => e.kind)).not.toContain("bump");
    expect(world.hearts).toBe(HEARTS);
    expect(world.topSpeed).toBeGreaterThan(5.5 * (STAR_RUN - 0.05));
    const later = run(world, GUARD_MS.star / 1000);
    expect(later).toContainEqual({ kind: "guardGone", guard: "star" });
    expect(world.players[0]?.guard).toBe(null);
    expect(world.hero.fast).toBe(false);
  });
});

describe("the bubble helmet (PG4C)", () => {
  it("takes the next bump, before the power-up and the hearts, then pops", () => {
    const world = holding(["frost", "helmet"], row("....a", 5));
    const events: WorldEvent[] = [];
    for (let i = 0; i < 240 && !events.some((e) => e.kind === "guardGone"); i += 1) events.push(...world.step(right));
    expect(events).toContainEqual({ kind: "guardGone", guard: "helmet" });
    expect(events.map((e) => e.kind)).not.toContain("powerLost");
    expect(world.players[0]?.guard).toBe(null);
    expect(world.players[0]?.power).toBe("frost");
    expect(world.hearts).toBe(HEARTS);
    expect(world.hero.bumpedUntil).toBeGreaterThan(world.clock); // knocked back and flashing, as a bump is
  });

  it("lasts until bumped", () => {
    const world = holding(["helmet"], row(""));
    run(world, 30);
    expect(world.players[0]?.guard).toBe("helmet");
  });

  it("goes with the hearts: run out of them and the protection is gone too", () => {
    const world = holding(["star"], row(""));
    world.hearts = 1;
    world.players[0]!.guard = null;
    world.give("buddy");
    world.join();
    // Player 2 runs out first: player 1's buddy stays.
    world.give("helmet", 1);
    world.players[1]!.hearts = 0;
    world.step(NO_MOVES);
    expect(world.players[0]?.guard).toBe("buddy");
    // Bumped with the helmet on and one heart: the helmet pops, then the last heart goes with the next bump.
    const w2 = holding(["helmet"], row("....a", 5));
    w2.hearts = 1;
    let events: WorldEvent[] = [];
    for (let k = 0; k < 6 && !events.some((e) => e.kind === "outOfHearts"); k += 1) {
      const way = w2.besideAlien();
      events = [...events, ...run(w2, 1.2, () => ({ left: way === "left", right: way === "right", jump: false }))];
    }
    const kinds = events.map((e) => e.kind);
    expect(kinds).toContain("outOfHearts");
    expect(kinds.indexOf("guardGone")).toBeLessThan(kinds.indexOf("outOfHearts"));
    expect(w2.players[0]?.guard).toBe(null);
  });
});

describe("the satellite buddy (PG4C)", () => {
  it("zaps an alien within reach, once a second, for 20 s", () => {
    const world = holding(["buddy"], row("..3", 5));
    const pin = pinAll(world);
    const events = run(world, 1.5, () => NO_MOVES, pin);
    const zaps = events.filter((e) => e.kind === "buddyZap");
    expect(zaps.length).toBe(2);
    expect(world.aliens[0]?.hitsLeft).toBe(1);
    expect(world.players[0]?.buddyZap).not.toBeNull();
    expect(BUDDY_MS).toBe(1000);
    const later = run(world, GUARD_MS.buddy / 1000);
    expect(later).toContainEqual({ kind: "guardGone", guard: "buddy" });
  });

  it("leaves an alien out of reach alone", () => {
    const world = holding(["buddy"], row(".......a", 5));
    const events = run(world, 1, () => NO_MOVES, pinAll(world));
    expect(events.map((e) => e.kind)).not.toContain("buddyZap");
  });
});

describe("protections and two players (PG4C)", () => {
  it("each astronaut's protection is its own", () => {
    const world = holding(["star"], row(""));
    world.join();
    world.step(NO_MOVES);
    expect(world.players[0]?.guard).toBe("star");
    expect(world.players[1]?.guard).toBe(null);
    world.give("helmet", 1);
    expect(world.players[1]?.guard).toBe("helmet");
  });
});
