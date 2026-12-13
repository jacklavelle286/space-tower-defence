// A level being played (PG2): a gate stops the astronaut until its question is over and then opens whatever the answer;
// a crystal stops it for a bonus question and pops; a beacon lights when passed and a fall comes back to it; the
// airlock ends the level; the tests' hook goes to the next gate, then the end.
import { describe, expect, it } from "vitest";
import { NO_MOVES, type Moves } from "./hero";
import { parseLevel } from "./level";
import { LEVELS } from "./levels";
import { HEARTS, World, type WorldEvent } from "./world";

const RIGHT: Moves = { left: false, right: true, jump: false };
const ground = "#".repeat(40);

/** Steps until an event of this kind (at most 5 s); true if it came. */
function until(world: World, moves: Moves, kind: WorldEvent["kind"]): boolean {
  for (let i = 0; i < 5 * 120; i += 1) if (world.step(moves).some((e) => e.kind === kind)) return true;
  return false;
}

function run(world: World, moves: Moves, seconds: number): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let i = 0; i < seconds * 120; i += 1) events.push(...world.step(moves));
  return events;
}

describe("a gate", () => {
  const level = parseLevel([...Array.from({ length: 8 }, () => ".".repeat(40)), "..S.......G..................E..........", ground, ground]);

  it("stops the astronaut and waits for the question, then opens", () => {
    const world = new World(level);
    const events = run(world, RIGHT, 3);
    expect(events).toContainEqual({ kind: "gate", index: 0 });
    expect(world.waiting).toEqual({ kind: "gate", index: 0, player: 0 });
    expect(world.hero.x + 0.7).toBeLessThanOrEqual(10.001);
    const x = world.hero.x;
    expect(run(world, RIGHT, 1)).toEqual([]); // nothing moves while the question is open
    expect(world.hero.x).toBe(x);
    world.openGate(0);
    expect(world.waiting).toBeNull();
    const after = run(world, RIGHT, 5);
    expect(after).toContainEqual({ kind: "end" });
    expect(world.ended).toBe(true);
  });

  it("cannot be jumped (four tiles tall)", () => {
    const world = new World(level);
    const events = run(world, { left: false, right: true, jump: true }, 3);
    expect(events).toContainEqual({ kind: "gate", index: 0 });
    expect(world.hero.x).toBeLessThan(10);
  });
});

describe("a crystal", () => {
  it("stops the astronaut for a bonus question and pops after it", () => {
    const level = parseLevel([...Array.from({ length: 8 }, () => ".".repeat(40)), "..S.....*....................E..........", ground, ground]);
    const world = new World(level);
    expect(run(world, RIGHT, 2)).toContainEqual({ kind: "crystal", index: 0 });
    world.takeCrystal(0);
    expect(world.crystalsTaken).toEqual([true]);
    expect(run(world, RIGHT, 5).filter((e) => e.kind === "crystal")).toEqual([]); // once only
  });
});

describe("a beacon and a crater", () => {
  const rows = [...Array.from({ length: 8 }, () => ".".repeat(40)), "..S......B...........................E..", ground.slice(0, 14) + "...." + ground.slice(18), ground.slice(0, 14) + "...." + ground.slice(18)];

  it("lights when passed, and a fall comes back beside it", () => {
    const world = new World(parseLevel(rows));
    expect(until(world, RIGHT, "beacon")).toBe(true);
    expect(until(world, RIGHT, "fellBack")).toBe(true);
    expect(world.beaconsLit).toEqual([true]);
    expect(Math.floor(world.hero.x + 0.35)).toBe(9);
  });

  it("with none lit, a fall comes back to the start", () => {
    const world = new World(parseLevel(rows.map((r) => r.replace("B", "."))));
    expect(until(world, RIGHT, "fellBack")).toBe(true);
    expect(Math.floor(world.hero.x + 0.35)).toBe(2);
  });
});

describe("the tests' hook", () => {
  it("goes to each gate in turn, then the end, on a real level", () => {
    const world = new World(LEVELS[0]!.level);
    for (let gate = 0; gate < world.level.gates.length; gate += 1) {
      world.skipAhead();
      expect(world.step(NO_MOVES)).toContainEqual({ kind: "gate", index: gate });
      world.openGate(gate);
    }
    expect(world.gatesLeft).toBe(0);
    world.skipAhead();
    expect(world.step(NO_MOVES)).toContainEqual({ kind: "end" });
  });
});

describe("hearts (PG2A)", () => {
  const row = (s: string) => s.padEnd(40, ".");
  const sky = Array.from({ length: 8 }, () => ".".repeat(40));

  it("an alien's bump costs a heart; with none left, back to the last beacon with all three, gates kept open", () => {
    const level = parseLevel([...sky, row("..S..B....G....a..........E"), ground, ground]);
    const world = new World(level);
    expect(world.hearts).toBe(HEARTS);
    expect(until(world, RIGHT, "gate")).toBe(true);
    world.openGate(0);
    const events = run(world, RIGHT, 8);
    const out = events.findIndex((e) => e.kind === "outOfHearts");
    expect(out).toBeGreaterThan(0);
    expect(events.slice(0, out).filter((e) => e.kind === "bump")).toHaveLength(HEARTS);
    expect(world.gatesOpen[0]).toBe(true);
    expect(world.hearts).toBeGreaterThan(0);
  });

  it("back at the beacon, standing, with every heart", () => {
    const level = parseLevel([...sky, row("..S..B.........2.........E"), ground, ground]);
    const world = new World(level);
    world.hearts = 1;
    expect(until(world, RIGHT, "outOfHearts")).toBe(true);
    expect(world.hearts).toBe(HEARTS);
    expect(Math.round(world.hero.x)).toBe(5);
  });

  it("a right answer gives one back, up to three", () => {
    const world = new World(parseLevel([...sky, row("..S.......E"), ground, ground]));
    expect(world.heal()).toBe(false);
    world.hearts = 1;
    expect(world.heal()).toBe(true);
    expect(world.hearts).toBe(2);
  });
});

describe("the new moves in a level (PG2A)", () => {
  const row = (s: string) => s.padEnd(40, ".");
  const sky = Array.from({ length: 8 }, () => ".".repeat(40));

  it("a zoom down onto an alien of 2 hits sends it away in one go; a plain jump on it only makes it flash", () => {
    const level = parseLevel([...sky, row("..S....2..................E"), ground, ground]);
    const drop = (pound: boolean) => {
      const world = new World(level);
      world.hero.x = 7.1;
      world.hero.y = 3;
      world.hero.onGround = false;
      const hits: WorldEvent[] = [];
      for (let i = 0; i < 240 && hits.length === 0; i += 1) {
        hits.push(...world.step({ ...NO_MOVES, pound }).filter((e) => e.kind === "stomp"));
      }
      return hits[0];
    };
    expect(drop(true)).toEqual({ kind: "stomp", gone: true });
    expect(drop(false)).toEqual({ kind: "stomp", gone: false });
  });

  it("a closed gate cannot be got over, even by a sprint and a double jump from high up", () => {
    const level = parseLevel([...sky, row("..S.----..G..........E"), ground, ground]);
    const world = new World(level);
    let jumps = 0;
    const events: WorldEvent[] = [];
    for (let i = 0; i < 6 * 120 && world.waiting === null; i += 1) {
      jumps += 1;
      events.push(...world.step({ left: false, right: true, sprint: true, jump: jumps % 40 < 25 }));
    }
    expect(world.waiting).toEqual({ kind: "gate", index: 0, player: 0 });
    expect(world.hero.x).toBeLessThan(10);
    expect(events.some((e) => e.kind === "end")).toBe(false);
  });
});
