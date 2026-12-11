import { describe, expect, it } from "vitest";
import { midpoint, pointAt } from "./pointer";

describe("where the remote points", () => {
  it("is nowhere when the camera sees no spot", () => {
    expect(midpoint([])).toBeNull();
    expect(pointAt([])).toBeNull();
  });

  it("uses the point between the two spots, or the one spot", () => {
    expect(midpoint([{ x: 414, y: 375 }, { x: 769, y: 411 }])).toEqual({ x: 591.5, y: 393 });
    expect(midpoint([{ x: 545, y: 6 }])).toEqual({ x: 545, y: 6 });
  });

  it("mirrors across but not up and down (the owner's remote, WR0)", () => {
    // Spots on the camera's left mean the remote points right; spots high in the picture mean it points high.
    expect(pointAt([{ x: 0, y: 0 }])).toEqual({ x: 1, y: 0 });
    expect(pointAt([{ x: 1023, y: 767 }])).toEqual({ x: 0, y: 1 });
    const middle = pointAt([{ x: 414, y: 375 }, { x: 769, y: 411 }]);
    expect(middle?.x).toBeCloseTo(0.422, 3);
    expect(middle?.y).toBeCloseTo(0.512, 3);
  });
});
