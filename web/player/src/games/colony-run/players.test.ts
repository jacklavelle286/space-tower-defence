// Two astronauts at once (PG4, scope-platform-game.md §3.3): player 2 joins beside player 1 and leaves again; each moves
// by its own controls and has its own hearts; the gates take turns between them, and a crystal is asked of whoever
// reached it; one who falls comes back beside the other, and one left far behind floats up beside the other.
import { describe, expect, it } from "vitest";
import { HERO_W, type Moves, NO_MOVES } from "./hero";
import { parseLevel } from "./level";
import { LEVELS } from "./levels";
import { HEARTS, SPREAD, World, type WorldEvent } from "./world";

const RIGHT: Moves = { left: false, right: true, jump: false };
const LEFT: Moves = { left: true, right: false, jump: false };
const sky = (n: number, width = 60) => Array.from({ length: n }, () => ".".repeat(width));
const ground = (width = 60) => "#".repeat(width);
/** A row of the level, made 60 wide. */
const line = (start: string, end = ".") => start + end.repeat(60 - start.length);
const crater = line("########.....", "#");

/** Steps until an event of this kind (at most 5 s), and gives every event to then. */
function until(world: World, one: Moves, two: Moves, kind: WorldEvent["kind"]): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let i = 0; i < 5 * 120 && !events.some((e) => e.kind === kind); i += 1) events.push(...world.step(one, two));
  return events;
}

function run(world: World, one: Moves, two: Moves, seconds: number): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let i = 0; i < seconds * 120; i += 1) events.push(...world.step(one, two));
  return events;
}

/** A level and a world with both astronauts standing at the start. */
function twoOn(rows: string[]): World {
  const world = new World(parseLevel(rows));
  expect(world.join()).toBe(true);
  run(world, NO_MOVES, NO_MOVES, 0.5);
  return world;
}

const two = (world: World) => world.players[1]!.hero;

describe("joining and leaving", () => {
  it("player 2 joins beside player 1, once, and leaves again", () => {
    const world = new World(parseLevel([...sky(8), line("..S.......................................................E"), ground(), ground()]));
    expect(world.twoPlayers).toBe(false);
    expect(world.join()).toBe(true);
    expect(world.join()).toBe(false);
    expect(world.players).toHaveLength(2);
    expect(two(world).x).toBeCloseTo(world.hero.x - 1); // a tile behind, where there is ground
    expect(world.players[1]!.hearts).toBe(HEARTS);
    expect(world.leave()).toBe(true);
    expect(world.leave()).toBe(false);
    expect(world.twoPlayers).toBe(false);
  });

  it("each moves by its own controls", () => {
    const world = twoOn([...sky(8), line("..S.......................................................E"), ground(), ground()]);
    const x1 = world.hero.x;
    const x2 = two(world).x;
    const events = run(world, NO_MOVES, { ...RIGHT, jump: true }, 1);
    expect(world.hero.x).toBeCloseTo(x1);
    expect(two(world).x).toBeGreaterThan(x2 + 2);
    // Player 2's events say so; player 1's say nothing (as before PG4).
    expect(events).toContainEqual({ kind: "jumped", player: 1 });
    run(world, LEFT, NO_MOVES, 0.5);
    expect(world.hero.x).toBeLessThan(x1);
  });
});

describe("gates in turn", () => {
  const rows = [...sky(8), line("..S.......G..........G.....................................E"), ground(), ground()];

  it("alternate between the two, the first player 1's; alone, every gate is player 1's", () => {
    const world = twoOn(rows);
    expect([0, 1, 2, 3].map((i) => world.gateTurn(i))).toEqual([0, 1, 0, 1]);
    world.leave();
    expect([0, 1].map((i) => world.gateTurn(i))).toEqual([0, 0]);
  });

  it("a gate reached by either stops both, and waits for the question of whoever's turn it is", () => {
    const world = twoOn(rows);
    const events = run(world, NO_MOVES, RIGHT, 3);
    expect(events).toContainEqual({ kind: "gate", index: 0 });
    expect(world.waiting).toEqual({ kind: "gate", index: 0, player: 0 });
    const x1 = world.hero.x;
    expect(run(world, RIGHT, RIGHT, 1)).toEqual([]);
    expect(world.hero.x).toBe(x1);
    world.openGate(0);
    const next = run(world, RIGHT, RIGHT, 5);
    expect(next).toContainEqual({ kind: "gate", index: 1, player: 1 });
    expect(world.waiting).toEqual({ kind: "gate", index: 1, player: 1 });
  });
});

describe("each their own", () => {
  it("hearts: an alien's bump costs only the one it touched, and a heart comes back to the one who earned it", () => {
    const world = twoOn([...sky(8), line("..S...........a............................................E"), ground(), ground()]);
    const events = run(world, NO_MOVES, RIGHT, 3);
    expect(events).toContainEqual({ kind: "bump", player: 1 });
    expect(world.players[1]!.hearts).toBeLessThan(HEARTS);
    expect(world.hearts).toBe(HEARTS);
    const before = world.players[1]!.hearts;
    expect(world.heal(1)).toBe(true);
    expect(world.players[1]!.hearts).toBe(before + 1);
    expect(world.heal(0)).toBe(false);
  });

  it("a crystal is asked of whoever reached it, and one pulled in is held by the one who pulled it", () => {
    const world = twoOn([...sky(8), line("..S.....*........*.........................................E"), ground(), ground()]);
    run(world, NO_MOVES, RIGHT, 2);
    expect(world.waiting).toEqual({ kind: "crystal", index: 0, player: 1 });
    world.takeCrystal(0);
    // Player 1 pulls the second in from where it stands.
    world.placeAt(12, 9);
    expect(world.grab(1, 0)).toBe(true);
    expect(world.grab(1, 1)).toBe(false); // one on its way already
    run(world, NO_MOVES, NO_MOVES, 1);
    expect(world.waiting).toEqual({ kind: "crystal", index: 1, player: 0 });
    const at = world.crystalAt(1)!;
    expect(Math.abs(at.x - (world.hero.x + HERO_W / 2))).toBeLessThan(0.01);
  });

  it("either at the airlock ends the level", () => {
    const world = twoOn([...sky(8), line("..S.........E"), ground(), ground()]);
    const events = run(world, NO_MOVES, RIGHT, 3);
    expect(events).toContainEqual({ kind: "end", player: 1 });
    expect(world.ended).toBe(true);
  });
});

describe("staying together", () => {
  it("one who falls into a crater comes back beside the other, where the other stands", () => {
    const world = twoOn([...sky(8), line("..S........................................................E"), crater, crater]);
    const events = until(world, NO_MOVES, RIGHT, "fellBack");
    expect(events).toContainEqual({ kind: "fellBack", player: 1 });
    expect(two(world).x).toBeCloseTo(world.hero.x, 1);
  });

  it("one with no hearts left comes back beside the other, with every heart", () => {
    const world = twoOn([...sky(8), line("..S...........a", "."), ground(), ground()]);
    const p2 = world.players[1]!;
    p2.hearts = 1;
    const events = until(world, NO_MOVES, RIGHT, "outOfHearts");
    expect(events).toContainEqual({ kind: "outOfHearts", player: 1 });
    expect(p2.hearts).toBe(HEARTS);
    expect(Math.abs(two(world).x - world.hero.x)).toBeLessThan(0.5);
  });

  it(`one left more than ${SPREAD} tiles behind floats up beside the other`, () => {
    const world = twoOn([...sky(8), line("..S.......................................................E"), ground(), ground()]);
    const events = run(world, { ...RIGHT, sprint: true }, NO_MOVES, 6);
    expect(events).toContainEqual({ kind: "carried", player: 1 });
    expect(Math.abs(two(world).x - world.hero.x)).toBeLessThanOrEqual(SPREAD);
  });

  it("player 1 alone is never carried or brought back anywhere but the last beacon", () => {
    const world = new World(parseLevel([...sky(8), line("..S........................................................E"), crater, crater]));
    const events: WorldEvent[] = [];
    for (let i = 0; i < 3 * 120 && !events.some((e) => e.kind === "fellBack"); i += 1) events.push(...world.step(RIGHT));
    expect(events.some((e) => e.kind === "carried")).toBe(false);
    expect(events).toContainEqual({ kind: "fellBack" });
    expect(world.hero.x).toBeLessThan(3);
  });
});

describe("the tests' hook with two", () => {
  it("takes both to each gate and the end of a real level", () => {
    const world = new World(LEVELS[0]!.level);
    world.join();
    for (let gate = 0; gate < world.level.gates.length; gate += 1) {
      world.skipAhead();
      const events = run(world, NO_MOVES, NO_MOVES, 0.1);
      expect(events.some((e) => e.kind === "gate")).toBe(true);
      expect(world.waiting?.player).toBe(world.gateTurn(gate));
      world.openGate(world.waiting!.index);
    }
    world.skipAhead();
    expect(run(world, NO_MOVES, NO_MOVES, 0.2).some((e) => e.kind === "end")).toBe(true);
  });
});
