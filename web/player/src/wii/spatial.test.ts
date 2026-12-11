import { describe, expect, it } from "vitest";
import { type Box, nearestInDirection } from "./spatial";

const box = (left: number, top: number, width = 100, height = 40): Box => ({ left, top, width, height });

describe("nearestInDirection (WR1)", () => {
  // A row of three buttons, a wide one under it, and one far off to the right lower down.
  const row = [box(0, 0), box(120, 0), box(240, 0)];
  const wide = box(0, 100, 340);
  const far = box(600, 300);

  it("moves along a row", () => {
    expect(nearestInDirection(row[0] as Box, [row[1] as Box, row[2] as Box], "right")).toBe(0);
    expect(nearestInDirection(row[2] as Box, [row[0] as Box, row[1] as Box], "left")).toBe(1);
  });

  it("nothing that way: -1", () => {
    expect(nearestInDirection(row[0] as Box, [row[1] as Box], "left")).toBe(-1);
    expect(nearestInDirection(row[0] as Box, [row[1] as Box], "up")).toBe(-1);
  });

  it("down from a row goes to what is straight below, not to something nearer off to the side", () => {
    expect(nearestInDirection(row[1] as Box, [far, wide], "down")).toBe(1);
  });

  it("up from a wide button goes to the nearest one above its middle", () => {
    expect(nearestInDirection(wide, row, "up")).toBe(1);
  });

  it("does not move to a box it overlaps", () => {
    expect(nearestInDirection(box(0, 0, 200, 200), [box(50, 50)], "right")).toBe(-1);
  });
});
