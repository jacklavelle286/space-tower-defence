// PG2B's level pieces (scope §3.5): bounce pads, low gravity, crumbly floor and cracked rock, moving and falling
// walkways, stomp combos, oxygen bubbles and pulling a crystal in; and the finishability test that knows them.
import { describe, expect, it } from "vitest";
import { DEFAULT_FEEL } from "./feel";
import { type Hero, HERO_H, HERO_W, heroAt, JumpTiming, type Moves, NO_MOVES, PAD_HEIGHT, stepHero, type StepEvents } from "./hero";
import { allBroken, breakableAt, parseLevel, solidAt } from "./level";
import { BUBBLE_BACK_MS, FALL_DELAY_MS, FALLER_BACK_MS, MOVER_SPEED } from "./pieces";
import { levelProblems, staticView } from "./reach";
import { COMBO, GRAB_MS, GRAB_RANGE, HEARTS, STEP, World, type WorldEvent } from "./world";

const W = 40;
const sky = (n: number) => Array.from({ length: n }, () => ".".repeat(W));
const ground = "#".repeat(W);
/** A row of `W` with `text` from column `at`. */
const row = (text: string, at = 0) => (".".repeat(at) + text + ".".repeat(W)).slice(0, W);

/** Plays `seconds` of the astronaut alone with the moves `at(t)`; the highest point and every step's events. */
function play(hero: Hero, rows: readonly string[], seconds: number, at: (t: number) => Moves = () => NO_MOVES) {
  const level = parseLevel(rows);
  const timing = new JumpTiming();
  let top = hero.y;
  const events: StepEvents[] = [];
  for (let i = 0; i < seconds * 120; i += 1) {
    const t = i * STEP;
    events.push(stepHero(hero, at(t), STEP, t * 1000, level, DEFAULT_FEEL, timing));
    top = Math.min(top, hero.y);
  }
  return { hero, top, events, count: (k: keyof StepEvents) => events.filter((e) => e[k]).length };
}

/** Steps a world `seconds` with the moves `at(t)`; every event. */
function run(world: World, seconds: number, at: (t: number) => Moves = () => NO_MOVES): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let i = 0; i < seconds * 120; i += 1) events.push(...world.step(at(i * STEP)));
  return events;
}

const right: Moves = { left: false, right: true, jump: false };
const pound: Moves = { left: false, right: false, jump: false, pound: true };

describe("level characters (PG2B)", () => {
  it("reads every piece", () => {
    const level = parseLevel([row("..~~*~~...O......"), row(".|.====...|..vvv."), row("S..^...%%%.o.....E"), ground]);
    expect(level.pads).toEqual([{ col: 3, row: 2 }]);
    expect(level.bubbles).toEqual([{ col: 10, row: 0 }]);
    expect([...level.lowGravity].sort()).toEqual(["2,0", "3,0", "4,0", "5,0", "6,0"]);
    expect(level.platforms).toEqual([
      { kind: "mover", col: 3, row: 1, length: 4, from: 2, to: 6 },
      { kind: "faller", col: 13, row: 1, length: 3, from: 13, to: 13 },
    ]);
    expect(solidAt(level, 8, 2)).toBe(true); // crumbly floor is solid
    expect(solidAt(level, 11, 2)).toBe(true); // and so is a cracked rock
    expect(solidAt(level, 4, 1)).toBe(false); // a moving walkway is not part of the grid
    expect(solidAt(allBroken(level), 8, 2)).toBe(false);
  });

  it("a moving walkway stops at ground, the level's edge and a gate's column", () => {
    const level = parseLevel([row("..#..==....G...."), row("S..............E"), ground]);
    expect(level.platforms[0]).toMatchObject({ from: 3, to: 9 });
  });
});

describe("bounce pads", () => {
  it("stepping on one throws the astronaut up about PAD_HEIGHT, with the double jump back", () => {
    const rows = [...sky(12), row("S.^"), ground];
    const p = play(heroAt(0, 12), rows, 1.2, (t) => (t < 0.5 ? right : NO_MOVES));
    expect(p.count("bounced")).toBeGreaterThanOrEqual(1);
    expect(heroAt(0, 12).y - p.top).toBeGreaterThan(PAD_HEIGHT - 0.5);
    expect(heroAt(0, 12).y - p.top).toBeLessThan(PAD_HEIGHT + 0.5);
  });
});

describe("low gravity", () => {
  it("a jump goes far higher and falls slower", () => {
    const jump = (t: number): Moves => ({ left: false, right: false, jump: t < 0.6 });
    const plain = play(heroAt(1, 22), [...sky(22), row(".S"), ground], 2, jump);
    const floaty = play(heroAt(1, 22), [...sky(22).map(() => row("~~~~~~")), row("~S~~~~"), ground], 2, jump);
    expect(heroAt(1, 22).y - floaty.top).toBeGreaterThan((heroAt(1, 22).y - plain.top) * 2);
  });
});

describe("crumbly floor and cracked rock", () => {
  it("a zoom down breaks a run of crumbly floor and drops on through it into the hidden place below", () => {
    const rows = [...sky(6), row("S......"), row("##%%%##"), row("#.....#"), row("#..*..#"), row("#######")];
    const world = new World(parseLevel(rows));
    world.hero.x = 3.1;
    world.hero.y = 3;
    const events = run(world, 1, (t) => (t > 0.1 ? pound : NO_MOVES));
    const broke = events.find((e) => e.kind === "broke");
    expect(broke).toMatchObject({ cells: expect.arrayContaining([{ col: 2, row: 7 }, { col: 3, row: 7 }, { col: 4, row: 7 }]) });
    expect(breakableAt(world.level, 2, 7)).toBe(false);
    expect(world.hero.y + HERO_H).toBeGreaterThan(8.5); // dropped into the hidden place
  });

  it("an ordinary landing does not break it, and a spin breaks a cracked rock beside the astronaut", () => {
    const rows = [...sky(6), row("S.o...."), row("%%%%%%%")];
    const world = new World(parseLevel(rows));
    run(world, 0.5);
    expect(world.hero.onGround).toBe(true);
    expect(breakableAt(world.level, 0, 7)).toBe(true);
    world.hero.x = 1.2;
    const events = run(world, 0.2, (t) => ({ ...NO_MOVES, spin: t > 0.05 }));
    expect(events).toContainEqual({ kind: "broke", cells: [{ col: 2, row: 6 }] });
  });
});

describe("moving and falling walkways", () => {
  it("a moving walkway slides to the end of its track, turns, and carries the astronaut standing on it", () => {
    const rows = [...sky(4), row(".S........"), row("|===.....|"), ...sky(3), ground];
    const world = new World(parseLevel(rows));
    run(world, 0.4); // lands on it
    expect(world.hero.riding).toBe(0);
    const x0 = world.hero.x;
    run(world, 1);
    expect(world.hero.x - x0).toBeCloseTo(MOVER_SPEED, 0);
    run(world, 1.5);
    expect(world.platforms[0]?.dir).toBe(-1); // turned at the | at column 9
    expect(world.platforms[0]?.x).toBeLessThan(6);
  });

  it("a falling walkway drops a moment after it is landed on, and comes back", () => {
    // The start is on a ledge of its own; the astronaut is put on the walkway.
    const rows = [...sky(4), row("........S."), row(".vvv...###"), ...sky(3)];
    const world = new World(parseLevel(rows));
    world.hero.x = 1.5;
    run(world, 0.05);
    expect(world.hero.riding).toBe(0);
    run(world, (FALL_DELAY_MS - 150) / 1000);
    expect(world.platforms[0]?.y).toBe(5);
    const events = run(world, 2);
    expect(events.some((e) => e.kind === "fellBack")).toBe(true); // it fell, and so did its rider
    expect(world.platforms[0]?.awayUntil).toBeGreaterThan(0);
    run(world, FALLER_BACK_MS / 1000 + 0.5);
    expect(world.platforms[0]).toMatchObject({ y: 5, awayUntil: 0, stoodAt: null });
  });


  it("the finishability test counts a moving walkway's whole track as a walkway", () => {
    const level = parseLevel([row("..===.....|."), row("S.........E."), ground].map((r) => r.slice(0, 12)));
    expect(staticView(level).rows[0]).toBe("----------|.");
  });
});

describe("combos and oxygen bubbles", () => {
  it(`${COMBO} aliens jumped on without touching the ground give a heart back`, () => {
    const world = new World(parseLevel([...sky(8), row("S......."), ground]));
    world.hearts = 1;
    const events: WorldEvent[] = [];
    for (let k = 0; k < COMBO; k += 1) {
      // An alien just under the falling astronaut, each time (the level has none of its own).
      world.hero.vy = 2;
      world.hero.onGround = false;
      world.hero.y = 3;
      world.aliens.push({ x: world.hero.x - 0.05, y: world.hero.y + HERO_H - 0.1, dir: 1, awayUntil: 0, home: { x: 0, y: 0 }, hits: 1, hitsLeft: 1, hurtUntil: 0, frozenUntil: 0, caughtFrom: null, heldBy: null });
      events.push(...world.step(NO_MOVES));
      world.aliens.pop();
    }
    expect(events.filter((e) => e.kind === "stomp")).toHaveLength(COMBO);
    expect(events).toContainEqual({ kind: "combo", healed: true });
    expect(world.hearts).toBe(2);
  });

  it("an oxygen bubble gives a heart back, pops, and comes back later", () => {
    const world = new World(parseLevel([...sky(8), row("S.O....."), ground]));
    world.hearts = 2;
    const events = run(world, 1, () => right);
    expect(events).toContainEqual({ kind: "bubble", healed: true });
    expect(world.hearts).toBe(HEARTS);
    expect(world.bubbles[0]?.awayUntil).toBeGreaterThan(world.clock);
    run(world, BUBBLE_BACK_MS / 1000);
    expect(world.bubbles[0]?.awayUntil).toBeLessThanOrEqual(world.clock);
  });
});

describe("pulling a crystal in by pointing", () => {
  const rows = [...sky(4), row("......*........."), ...sky(3), row("S..............E"), ground];

  it(`a crystal within ${GRAB_RANGE} tiles is pulled in, then asks`, () => {
    const world = new World(parseLevel(rows));
    run(world, 0.2);
    expect(world.grab(0)).toBe(true);
    expect(world.grab(0)).toBe(false); // one at a time
    const events = run(world, GRAB_MS / 1000 + 0.1);
    expect(events).toContainEqual({ kind: "crystal", index: 0 });
    expect(world.waiting).toEqual({ kind: "crystal", index: 0, player: 0 });
    const at = world.crystalAt(0);
    expect(at?.x).toBeCloseTo(world.hero.x + HERO_W / 2, 1);
  });

  it("one too far away is not", () => {
    const far = [...sky(4), row("..............*." + ".".repeat(W)), ...sky(3), row("S..............E"), ground];
    const world = new World(parseLevel(far.map((r) => r.slice(0, W))));
    world.hero.x = 0;
    expect(world.grab(0)).toBe(false);
  });

  it("the tests' hook stands the astronaut near enough, not touching", () => {
    const world = new World(parseLevel(rows));
    run(world, 0.2);
    expect(world.nearCrystal()).toBe(0);
    expect(world.grab(0)).toBe(true);
  });
});

describe("the finishability test with the pieces", () => {
  const g = (n: number) => Array.from({ length: n }, () => ground);

  it("a hidden place under crumbly floor counts its crystal, and must have a way out", () => {
    const fine = parseLevel([...sky(8), row("S.................E."), row("######%%%###########"), row("#####.....##########"), row("#####..*..##########"), ...g(1)].map((r) => r.slice(0, 20)));
    expect(levelProblems(fine)).toEqual([]);
    const deep = parseLevel(
      [...sky(8), row("S.................E."), row("######%%%###########"), ...Array.from({ length: 6 }, () => row("#####.....##########")), row("#####..*..##########"), ...g(1)].map((r) => r.slice(0, 20)),
    );
    expect(levelProblems(deep)).toContain("the hidden place at column 5 has no way out");
  });

  it("a level never needs crumbly floor broken", () => {
    const level = parseLevel([...sky(8), row("S........%%%%%%...E."), row("#########......#####"), ...g(1)].map((r) => r.slice(0, 20)));
    expect(levelProblems(level)).toEqual([]);
    const walled = parseLevel([...sky(4), ...sky(4).map(() => row("..........o.........")), row("S.........o.......E."), ...g(2)].map((r) => r.slice(0, 20)));
    expect(levelProblems(walled)).toContain("the end (column 18) cannot be reached");
  });

  it("a bounce pad gets up a ledge a jump cannot", () => {
    // A block five tiles tall from column 10, the end on top of it.
    const ledge = (pad: boolean) => [
      ...sky(3),
      row("E", 12),
      ...Array.from({ length: 5 }, () => ".".repeat(10) + "#".repeat(W - 10)),
      (pad ? "S.....^..." : "S.........") + "#".repeat(W - 10),
      ground,
    ];
    expect(levelProblems(parseLevel(ledge(false)))).toContain("the end (column 12) cannot be reached");
    expect(levelProblems(parseLevel(ledge(true)))).toEqual([]);
  });

});
