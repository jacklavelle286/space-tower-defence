// A level being played (PG2): a gate stops the astronaut until its question is over and then opens whatever the answer;
// a crystal stops it for a bonus question and pops; a beacon lights when passed and a fall comes back to it; the
// airlock ends the level; the tests' hook goes to the next gate, then the end.
import { describe, expect, it } from "vitest";
import { NO_MOVES, type Moves } from "./hero";
import { parseLevel } from "./level";
import { LEVELS } from "./levels";
import { World, type WorldEvent } from "./world";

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
    expect(world.waiting).toEqual({ kind: "gate", index: 0 });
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
