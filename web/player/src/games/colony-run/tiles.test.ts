// The Moon's tiles on a level (PG2): the ground's top where air is above, its ends at crater walls, the inside below,
// a walkway's two ends and middle, and both variants of the top used along a long run so no grid shows.
import { describe, expect, it } from "vitest";
import { MOON } from "./art";
import { parseLevel } from "./level";
import { LEVELS } from "./levels";
import { tileFor } from "./tiles";

describe("tileFor", () => {
  const level = parseLevel(["..........", "S..---....", "####..####", "####..####"]);

  it("draws the ground's top, its ends at a crater, and the inside", () => {
    expect(tileFor(level, 0, 2)).toBe(MOON.groundTop);
    expect(tileFor(level, 3, 2)).toBe(MOON.groundTopRight);
    expect(tileFor(level, 6, 2)).toBe(MOON.groundTopLeft);
    expect(tileFor(level, 3, 3)).toBe(MOON.groundFillRight);
    expect(tileFor(level, 6, 3)).toBe(MOON.groundFillLeft);
    expect(tileFor(level, 1, 3)).toBe(MOON.groundFill);
    expect(tileFor(level, 4, 2)).toBeNull();
  });

  it("draws a walkway's ends and middle", () => {
    expect([3, 4, 5].map((col) => tileFor(level, col, 1))).toEqual([MOON.walkwayLeft, MOON.walkwayMid, MOON.walkwayRight]);
  });

  it("mixes both variants of the ground's top along a real level", () => {
    const tops = new Set(Array.from({ length: 40 }, (_, col) => tileFor(LEVELS[0]!.level, col, 12)));
    expect(tops.has(MOON.groundTop) && tops.has(MOON.groundTop2)).toBe(true);
  });
});
