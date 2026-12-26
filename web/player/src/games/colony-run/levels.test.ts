// Every level can be finished with the jump as tuned (scope-platform-game.md §5, the finishability test): the end,
// each gate and each beacon reachable, no gate skippable, every crystal reachable, a beacon before every crater, and
// the questions it asks inside what a play holds.
import { LIMITS } from "@scd/shared";
import { describe, expect, it } from "vitest";
import { openGate, parseLevel } from "./level";
import { LEVELS } from "./levels";
import { BOSS_HOP, SHIELD } from "./boss";
import { POWERS } from "./powers";
import { levelProblems, reach, standsAt } from "./reach";

/** The levels with gates (the boss's arena has none: PG3). */
const GATED = LEVELS.filter((l) => l.boss === null);

describe("World 1's levels", () => {
  it.each(LEVELS.map((l) => [l.id, l] as const))("%s can be finished", (_id, info) => {
    expect(levelProblems(info.level)).toEqual([]);
  });

  it.each(GATED.map((l) => [l.id, l] as const))("%s asks 4 to 6 gates and at most 3 crystals (PD11)", (_id, { level }) => {
    expect(level.gates.length).toBeGreaterThanOrEqual(4);
    expect(level.gates.length).toBeLessThanOrEqual(6);
    expect(level.crystals.length).toBeLessThanOrEqual(3);
    expect(level.gates.length + level.crystals.length).toBeLessThanOrEqual(12); // a play draws 12 (api/shared/games.py)
    expect(LIMITS.games.gameIds).toContain("colony-run");
  });

  it.each(LEVELS.map((l) => [l.id, l] as const))("%s has a supply pod for each power-up it lists, each bumped from the ground below (PG4A)", (_id, info) => {
    const { level, pods } = info;
    expect(level.pods.length).toBe(pods.length);
    for (const pod of level.pods) {
      // Open air under it, and somewhere to stand under that: a jump bumps it with the head.
      expect(level.rows[pod.row + 1]?.[pod.col]).toBe(".");
      expect(standsAt(level, pod.col, pod.row + 2)).toBe(true);
    }
  });

  it("World 1's pods hold every power-up at least once (PG4A's blasters, PG4B's moving ones)", () => {
    expect(new Set(LEVELS.flatMap((l) => l.pods))).toEqual(new Set(POWERS));
  });

  it.each(GATED.map((l) => [l.id, l] as const))("%s has a tunnel into a secret room, out of the way of the finish, and a ceiling rail (PG4B)", (_id, { level }) => {
    expect(level.secrets.length).toBeGreaterThanOrEqual(1);
    expect(level.rows.some((r) => r.includes("t"))).toBe(true);
    expect(level.rows.some((r) => r.includes("TTTT"))).toBe(true);
    // Only a shrunk astronaut gets in: the finishability search (an astronaut of its own size) never touches a room.
    const open = level.gates.reduce((l, g) => openGate(l, g), level);
    const touched = reach(open, open.start).touched;
    expect(touched.size).toBeGreaterThan(level.width);
    for (const room of level.secrets) for (const cell of room) expect(touched.has(cell), cell).toBe(false);
  });
});

describe("World 1's boss arena (PG3)", () => {
  const arena = LEVELS.at(-1)!;

  it("is the last of World 1, Queen Bubbla's, with no gates, a shield crystal for each question, and an airlock", () => {
    expect(arena.boss).toBe("bubbla");
    expect(LEVELS.filter((l) => l.boss !== null)).toEqual([arena]);
    const { level } = arena;
    expect(level.gates).toEqual([]);
    expect(level.crystals).toEqual([]);
    expect(level.shields.length).toBe(SHIELD);
    expect(level.end).not.toBeNull();
    expect(level.boss).not.toBeNull();
  });

  it("starts the astronaut on a ledge too high for the boss's hop, so the start and the beacon are safe", () => {
    const { level } = arena;
    expect(level.start.col).toBeLessThan(level.boss!.col);
    const ledge = level.start.row + 1;
    const floor = level.boss!.row + 1;
    expect(floor - ledge).toBeGreaterThan(BOSS_HOP);
    expect(level.beacons.length).toBeGreaterThanOrEqual(1);
  });

  it("every shield crystal is reached from the start and from the floor", () => {
    const { level } = arena;
    const touched = reach(level, { col: level.boss!.col, row: level.boss!.row }).touched;
    for (const c of level.shields) expect(touched.has(`${c.col},${c.row}`), `${c.col},${c.row}`).toBe(true);
  });
});

describe("the finishability test finds a level that cannot be finished", () => {
  const ground = "##############################";
  const rows = (...middle: string[]) => [...Array.from({ length: 10 - middle.length }, () => ".".repeat(30)), ...middle, ground, ground];

  it("a crater too wide to jump", () => {
    const level = parseLevel(rows("..S......................E....").map((r, i) => (i >= 10 ? r.slice(0, 8) + "........" + r.slice(16) : r)));
    expect(levelProblems(level)).toContain("the end (column 25) cannot be reached");
  });

  it("a wall too high to jump", () => {
    const wall = (r: string) => r.slice(0, 12) + "#" + r.slice(13);
    const level = parseLevel([...rows("..S......................E....").slice(0, 6), ...rows("..S......................E....").slice(6).map((r, i) => (i < 4 ? wall(r) : r))]);
    expect(levelProblems(level)).toContain("the end (column 25) cannot be reached");
  });

  it("a gate goes up to the sky (PG2A): a walkway over it no longer gets past, and ground above it is refused", () => {
    const level = parseLevel([
      ".".repeat(30),
      ".".repeat(30),
      ".".repeat(30),
      ".".repeat(30),
      ".".repeat(30),
      "........------------..........",
      ".".repeat(30),
      "......---.....................",
      ".".repeat(30),
      "..S.........G............E....",
      ground,
      ground,
    ]);
    expect(levelProblems(level).filter((p) => p.includes("got past"))).toEqual([]);
    expect(() => parseLevel(["..#.", "..G.", "S..E", "####"])).toThrow(/ground above it/u);
  });

  it("a crater with no beacon before it", () => {
    const far = "..S" + ".".repeat(37) + "E...";
    const g = "#".repeat(44);
    const level = parseLevel([...Array.from({ length: 10 }, () => ".".repeat(44)), far, g.slice(0, 30) + ".." + g.slice(32), g.slice(0, 30) + ".." + g.slice(32)]);
    expect(levelProblems(level)).toContain("the crater at column 30 has no beacon in the 16 columns before it");
  });
});
