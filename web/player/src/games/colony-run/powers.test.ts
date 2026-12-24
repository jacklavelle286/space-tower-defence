// PG4A's power-ups (scope §3.6): supply pods, capsules, one held at a time and lost to a bump before a heart, and the
// six blasters fired on a tap of the sprint button.
import { describe, expect, it } from "vitest";
import { ALIEN_H, ALIEN_W, type Alien, CAUGHT_MS, frozen, FROZEN_MS, isHere } from "./aliens";
import { HERO_H, HERO_W, type Moves, NO_MOVES } from "./hero";
import { parseLevel } from "./level";
import { isProtection, MAX_OUT, ORBIT_REACH, POWERS, type PowerKind, TRACTOR_REACH } from "./powers";
import { GRAB_RANGE, HEARTS, STEP, World, type WorldEvent } from "./world";

const W = 40;
const sky = (n: number) => Array.from({ length: n }, () => ".".repeat(W));
const ground = "#".repeat(W);
/** A row of `W` with `text` from column `at`. */
const row = (text: string, at = 0) => (".".repeat(at) + text + ".".repeat(W)).slice(0, W);
/** Open ground: the astronaut stands on row 8. */
const flat = (stand: string, under = ground) => [...sky(8), stand, under, ground];

/** Steps a world `seconds` with the moves `at(t)`, calling `each` before every step; every event. */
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
const pound: Moves = { left: false, right: false, jump: false, pound: true };

/** A world on open ground with player 1 standing at `col` facing right, holding `power`. */
function holding(power: PowerKind | null, stand: string, col = 5, under = ground): World {
  const world = new World(parseLevel(flat(stand, under)));
  world.placeAt(col, 8);
  world.hero.facing = 1;
  world.give(power);
  return world;
}

/** Keeps an alien where it is (it would walk off), for a shot's aim. */
const pin = (alien: Alien) => {
  const { x, y } = alien;
  return () => {
    if (alien.caughtFrom !== null || alien.heldBy !== null) return;
    alien.x = x;
    alien.y = y;
  };
};

describe("supply pods (PG4A)", () => {
  const rows = [...sky(6), row("P", 5), row(""), row("S"), ground, ground];

  it("a pod bumped from below by the head pops out a capsule that slides off ahead onto the ground; the pod goes dark", () => {
    const world = new World(parseLevel(rows), undefined, ["frost"]);
    world.placeAt(5, 8);
    const events = run(world, 1.5, (t) => (t < 0.3 ? jump : NO_MOVES));
    expect(events).toContainEqual({ kind: "pod", index: 0 });
    expect(world.pods[0]?.full).toBe(false);
    // The capsule popped up, slid off the pod the way the astronaut faced, and rests on the ground there, still.
    expect(world.capsules).toHaveLength(1);
    const capsule = world.capsules[0];
    expect(capsule).toMatchObject({ kind: "frost", vx: 0 });
    expect(capsule?.x).toBeGreaterThan(6.3);
    expect(capsule?.x).toBeLessThan(8);
    expect(capsule?.y).toBeCloseTo(9 - 0.35, 5);
    // Bumped again, an empty pod gives nothing.
    world.placeAt(5, 8);
    expect(kinds(run(world, 0.8, (t) => (t < 0.3 ? jump : NO_MOVES)))).not.toContain("pod");
  });

  it("a zoom down onto a pod pops it too", () => {
    const world = new World(parseLevel(rows));
    world.placeAt(5, 2);
    const events = run(world, 1, (t) => (t > 0.05 && t < 0.1 ? pound : NO_MOVES));
    expect(events).toContainEqual({ kind: "pod", index: 0 });
    // Standing on the pod, the astronaut takes the capsule as it pops out (the level's list left out: the blasters in
    // turn).
    expect(events).toContainEqual({ kind: "powerUp", power: "plasma" });
  });

  it("touching a capsule gives its power-up, one held at a time", () => {
    const world = new World(parseLevel(rows), undefined, ["orbit"]);
    world.placeAt(5, 8);
    run(world, 1.5, (t) => (t < 0.3 ? jump : NO_MOVES));
    world.give("plasma");
    expect(run(world, 0.6, () => ({ left: false, right: true, jump: false }))).toContainEqual({ kind: "powerUp", power: "orbit" });
    expect(world.players[0]?.power).toBe("orbit");
    expect(world.capsules).toEqual([]);
  });

  it("the pods hold the level's list left to right, repeating it when it is shorter", () => {
    const world = new World(parseLevel([...sky(6), row("P..P..P", 5), row(""), row("S"), ground]), undefined, ["comet", "bubble"]);
    expect(world.pods.map((p) => p.kind)).toEqual(["comet", "bubble", "comet"]);
  });

  it("every level starts with no power-up held", () => {
    expect(new World(parseLevel(rows)).players[0]?.power).toBeNull();
  });
});

describe("getting hit with a power-up (PG4A)", () => {
  it("a bump takes the power-up before a heart; the next bump takes a heart", () => {
    const world = holding("plasma", row("S.........a"));
    const way = world.besideAlien();
    expect(way).not.toBeNull();
    const toward: Moves = { left: way === "left", right: way === "right", jump: false };
    const first = run(world, 1, () => toward);
    expect(first).toContainEqual({ kind: "powerLost", power: "plasma" });
    expect(kinds(first)).not.toContain("bump");
    expect(world.hearts).toBe(HEARTS);
    expect(world.players[0]?.power).toBeNull();
    world.besideAlien();
    expect(kinds(run(world, 1, () => toward))).toContain("bump");
    expect(world.hearts).toBe(HEARTS - 1);
  });

  it("with no hearts left the power-up goes too", () => {
    const world = holding("frost", row("S.........a"));
    world.hearts = 1;
    world.give("frost");
    // The power-up takes the first bump; then the last heart, and back to the start with none.
    for (const expected of ["powerLost", "outOfHearts"]) {
      const way = world.besideAlien();
      expect(kinds(run(world, 1, () => ({ left: way === "left", right: way === "right", jump: false })))).toContain(expected);
    }
    expect(world.players[0]?.power).toBeNull();
  });
});

describe("the plasma blaster (PG4A)", () => {
  it("a tap fires a ball that bounces along the ground and hits an alien", () => {
    const world = holding("plasma", row("S.............a"));
    const alien = world.aliens[0] as Alien;
    expect(tapFire(world)).toContainEqual({ kind: "fired", power: "plasma" });
    expect(world.shots).toHaveLength(1);
    let lowest = 0;
    let bounced = false;
    const events = run(world, 1.6, undefined, () => {
      pin(alien)();
      const s = world.shots[0];
      if (s === undefined) return;
      if (s.vy < 0) bounced = true;
      lowest = Math.max(lowest, s.y);
    });
    expect(bounced).toBe(true);
    expect(lowest).toBeLessThanOrEqual(9); // never into the ground
    expect(events).toContainEqual({ kind: "zapped", power: "plasma", gone: true });
    expect(isHere(alien, world.clock)).toBe(false);
  });

  it(`at most ${MAX_OUT.plasma} out at once; holding sprint fires once`, () => {
    const world = holding("plasma", row("S"));
    for (let i = 0; i < 4; i += 1) tapFire(world);
    expect(world.shots).toHaveLength(MAX_OUT.plasma);
    const held = holding("plasma", row("S"));
    run(held, 0.3, () => ({ ...NO_MOVES, sprint: true }));
    expect(held.shots).toHaveLength(1);
  });

  it("breaks a cracked rock it meets", () => {
    const world = holding("plasma", row("S.........o"));
    tapFire(world);
    expect(run(world, 1.5)).toContainEqual({ kind: "broke", cells: [{ col: 10, row: 8 }] });
  });

  it("nothing fires without a power-up, or while knocked back", () => {
    const world = holding(null, row("S"));
    tapFire(world);
    expect(world.shots).toEqual([]);
    world.give("plasma");
    world.hero.bumpedUntil = world.clock + 500;
    tapFire(world);
    expect(world.shots).toEqual([]);
  });
});

describe("the frost blaster (PG4A)", () => {
  it("freezes an alien into a block of ice that stays put, does no harm, can be stood on, and thaws", () => {
    const world = holding("frost", row("S.........a"));
    const alien = world.aliens[0] as Alien;
    tapFire(world);
    const events = run(world, 1.5, undefined, pin(alien));
    expect(events).toContainEqual({ kind: "zapped", power: "frost", gone: false });
    expect(frozen(alien, world.clock)).toBe(true);
    const at = alien.x;
    run(world, 0.5);
    expect(alien.x).toBe(at);
    // Walked into, it does no harm.
    world.placeAt(Math.floor(alien.x) - 2, 8);
    expect(kinds(run(world, 0.8, () => ({ left: false, right: true, jump: false })))).not.toContain("bump");
    // Dropped onto, it holds the astronaut up.
    Object.assign(world.hero, { x: alien.x + (ALIEN_W - HERO_W) / 2, y: alien.y - 3, vx: 0, vy: 0, onGround: false });
    run(world, 0.6);
    expect(world.hero.y + HERO_H).toBeCloseTo(alien.y, 5);
    expect(world.hero.onGround).toBe(true);
    // Then it thaws.
    run(world, FROZEN_MS / 1000);
    expect(frozen(alien, world.clock)).toBe(false);
  });

  it("a zoom down onto a frozen alien shatters it, back to its portal", () => {
    const world = holding("frost", row("S.........3"));
    const alien = world.aliens[0] as Alien;
    tapFire(world);
    run(world, 1.5, undefined, pin(alien));
    expect(frozen(alien, world.clock)).toBe(true);
    Object.assign(world.hero, { x: alien.x + (ALIEN_W - HERO_W) / 2, y: alien.y - 3, vx: 0, vy: 0, onGround: false });
    const events = run(world, 1, (t) => (t > 0.05 && t < 0.1 ? pound : NO_MOVES));
    expect(kinds(events)).toContain("shattered");
    expect(isHere(alien, world.clock)).toBe(false); // three hits it had, gone at once
  });
});

describe("the bubble blaster (PG4A)", () => {
  it("catches an alien, which floats up and away to its portal", () => {
    const world = holding("bubble", row("S......a"));
    const alien = world.aliens[0] as Alien;
    tapFire(world);
    const events = run(world, 2.5, undefined, pin(alien));
    expect(events).toContainEqual({ kind: "zapped", power: "bubble", gone: false });
    expect(alien.caughtFrom).not.toBeNull();
    const y = alien.y;
    run(world, 0.5);
    expect(alien.y).toBeLessThan(y);
    run(world, CAUGHT_MS / 1000);
    expect(isHere(alien, world.clock)).toBe(false);
  });

  it("landing on a caught alien pops it with a big bounce", () => {
    const world = holding("bubble", row("S......a"));
    const alien = world.aliens[0] as Alien;
    tapFire(world);
    run(world, 2.5, undefined, pin(alien));
    expect(alien.caughtFrom).not.toBeNull();
    Object.assign(world.hero, { x: alien.x + (ALIEN_W - HERO_W) / 2, y: alien.y - 1.2, vx: 0, vy: 2, onGround: false });
    let fastestUp = 0;
    const events = run(world, 0.3, undefined, () => {
      fastestUp = Math.min(fastestUp, world.hero.vy);
    });
    expect(events).toContainEqual({ kind: "stomp", gone: true });
    expect(isHere(alien, world.clock)).toBe(false);
    expect(fastestUp).toBeLessThan(-15); // higher than a stomp's bounce
  });
});

describe("the orbit disc (PG4A)", () => {
  it(`flies ${ORBIT_REACH} tiles out and comes back to its thrower; one out at a time`, () => {
    const world = holding("orbit", row("S"));
    tapFire(world);
    tapFire(world);
    expect(world.shots).toHaveLength(1);
    const from = world.shots[0]?.fromX ?? 0;
    let furthest = 0;
    run(world, 3, undefined, () => {
      const s = world.shots[0];
      if (s !== undefined) furthest = Math.max(furthest, s.x - from);
    });
    expect(furthest).toBeGreaterThanOrEqual(ORBIT_REACH - 0.01);
    expect(furthest).toBeLessThan(ORBIT_REACH + 0.5);
    expect(world.shots).toEqual([]); // caught again
  });

  it("hits an alien on the way out and again on the way back", () => {
    const world = holding("orbit", row("S........2"));
    const alien = world.aliens[0] as Alien;
    tapFire(world);
    const zaps = run(world, 3, undefined, pin(alien)).filter((e) => e.kind === "zapped");
    expect(zaps).toEqual([
      { kind: "zapped", power: "orbit", gone: false },
      { kind: "zapped", power: "orbit", gone: true },
    ]);
  });
});

describe("the comet lobber (PG4A)", () => {
  it("throws a comet up and ahead that breaks the crumbly floor where it lands, along its run", () => {
    const under = "#".repeat(8) + "%%%%%%" + "#".repeat(W - 14);
    const world = holding("comet", row("S"), 5, under);
    tapFire(world);
    let highest = 9;
    const events = run(world, 1.5, undefined, () => {
      highest = Math.min(highest, world.shots[0]?.y ?? 9);
    });
    expect(highest).toBeLessThan(7.5); // an arc, above the astronaut's head
    const broke = events.find((e) => e.kind === "broke");
    expect(broke).toEqual({ kind: "broke", cells: expect.arrayContaining([8, 9, 10, 11, 12, 13].map((col) => ({ col, row: 9 }))) });
  });

  it("two hits to an alien it passes: a tough one is sent back to its portal", () => {
    const world = holding("comet", row("S"));
    world.aliens.push({ x: 0, y: 0, dir: 1, awayUntil: 0, home: { x: 0, y: 0 }, hits: 2, hitsLeft: 2, hurtUntil: 0, frozenUntil: 0, caughtFrom: null, heldBy: null });
    const alien = world.aliens[0] as Alien;
    tapFire(world);
    // The alien stands just where the comet comes down.
    const events = run(world, 1.5, undefined, () => {
      const s = world.shots[0];
      if (s !== undefined && s.vy > 0 && s.y > 8) Object.assign(alien, { x: s.x - ALIEN_W / 2, y: 9 - ALIEN_H });
      else if (s !== undefined) Object.assign(alien, { x: 30, y: 9 - ALIEN_H });
    });
    expect(events).toContainEqual({ kind: "zapped", power: "comet", gone: true });
  });
});

describe("the tractor beam (PG4A)", () => {
  it(`a tap lifts the nearest alien ahead within ${TRACTOR_REACH} tiles over the astronaut's head; the next throws it`, () => {
    const world = holding("tractor", row("S.......a.......a"));
    const [near, far] = world.aliens as [Alien, Alien];
    run(world, 0.05, undefined, pin(far));
    expect(tapFire(world)).toContainEqual({ kind: "lifted" });
    expect(near.heldBy).toBe(0);
    run(world, 0.6, undefined, pin(far));
    expect(near.y + ALIEN_H).toBeLessThan(world.hero.y);
    expect(Math.abs(near.x + ALIEN_W / 2 - (world.hero.x + HERO_W / 2))).toBeLessThan(0.05);
    // Held up, it does no harm and is not met.
    expect(tapFire(world)).toContainEqual({ kind: "fired", power: "tractor" });
    expect(isHere(near, world.clock)).toBe(false);
    expect(world.shots[0]).toMatchObject({ kind: "tractor", alien: 0 });
    expect(run(world, 1.2, undefined, pin(far))).toContainEqual({ kind: "zapped", power: "tractor", gone: true });
    expect(isHere(far, world.clock)).toBe(false);
  });

  it("lifts nothing behind or out of reach", () => {
    const world = holding("tractor", row("a........S"), 9);
    expect(kinds(tapFire(world))).not.toContain("lifted");
  });

  it("pointing at an alien and B lifts it, near enough and with the tractor beam held", () => {
    const world = holding("tractor", row("S........a"));
    expect(holding("plasma", row("S........a")).lift(0)).toEqual([]);
    expect(world.canLift(0)).toBe(true);
    expect(world.lift(0)).toEqual([{ kind: "lifted" }]);
    expect(world.canLift(0)).toBe(false);
    const far = holding("tractor", row("S" + ".".repeat(GRAB_RANGE + 6) + "a"));
    expect(far.lift(0)).toEqual([]);
  });

  it("a bump lets the lifted alien go, back to its portal, with the power-up", () => {
    const world = holding("tractor", row("S.......a.......a"));
    tapFire(world);
    const held = world.aliens[0] as Alien;
    expect(held.heldBy).toBe(0);
    const way = world.besideAlien();
    expect(run(world, 1, () => ({ left: way === "left", right: way === "right", jump: false }))).toContainEqual({ kind: "powerLost", power: "tractor" });
    expect(isHere(held, world.clock)).toBe(false);
    expect(world.players[0]?.lifting).toBeNull();
  });
});

describe("right answers and two players (PG4A)", () => {
  it("a right answer at a crystal drops every power-up in turn (PG4B: the moving ones after the blasters; PG4C: then the protections); the capsule lands on the astronaut", () => {
    const world = holding(null, row("S"));
    const given: (PowerKind | null)[] = [];
    for (let i = 0; i < POWERS.length + 1; i += 1) {
      given.push(world.dropPower(0));
      run(world, 0.8);
      const kind = given[i] ?? null;
      const p = world.players[0];
      expect(kind !== null && isProtection(kind) ? p?.guard : p?.power).toBe(kind);
    }
    expect(given).toEqual([...POWERS, POWERS[0]]);
  });

  it("each astronaut holds their own; a capsule goes to whoever touches it first", () => {
    const world = holding("plasma", row("S"));
    world.join();
    world.placeAt(10, 8, 1);
    world.dropPower(1);
    expect(run(world, 0.8)).toContainEqual({ kind: "powerUp", power: "plasma", player: 1 });
    expect(world.players.map((p) => p.power)).toEqual(["plasma", "plasma"]);
  });

  it("a shot never hurts the other astronaut", () => {
    const world = holding("plasma", row("S"));
    world.join();
    world.give("frost", 1);
    world.placeAt(9, 8, 1);
    tapFire(world);
    const events = run(world, 1.6);
    expect(kinds(events)).not.toContain("bump");
    expect(kinds(events)).not.toContain("powerLost");
    expect(world.players[1]).toMatchObject({ hearts: HEARTS, power: "frost" });
  });

  it("player 2 leaving lets go of their lifted alien and takes their shots", () => {
    const world = holding(null, row("S......a"));
    world.join();
    world.placeAt(5, 8, 1);
    world.give("tractor", 1);
    const p2 = world.players[1];
    if (p2 === undefined) throw new Error("no player 2");
    p2.hero.facing = 1;
    world.step(NO_MOVES, { ...NO_MOVES, sprint: true });
    expect(world.aliens[0]?.heldBy).toBe(1);
    world.leave();
    expect(isHere(world.aliens[0] as Alien, world.clock)).toBe(false);
    expect(world.shots).toEqual([]);
  });
});
