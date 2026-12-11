import { describe, expect, it } from "vitest";
import recorded from "./fixtures/wr0-pointing.json";
import { AimReader, HIDE_AFTER_MS, midpoint, Pointer, pointAt, REACH, screenPoint, spotsFor } from "./pointer";
import { decodeReport37 } from "./protocol";

const TV = { width: 1920, height: 1080 };

describe("where the remote points: the WR0 test page's raw mapping", () => {
  it("is nowhere when the camera sees no spot", () => {
    expect(midpoint([])).toBeNull();
    expect(pointAt([])).toBeNull();
  });

  it("uses the point between the two spots, or the one spot", () => {
    expect(midpoint([{ x: 414, y: 375 }, { x: 769, y: 411 }])).toEqual({ x: 591.5, y: 393 });
    expect(midpoint([{ x: 545, y: 6 }])).toEqual({ x: 545, y: 6 });
  });

  it("mirrors across but not up and down (the owner's remote, WR0)", () => {
    expect(pointAt([{ x: 0, y: 0 }])).toEqual({ x: 1, y: 0 });
    expect(pointAt([{ x: 1023, y: 767 }])).toEqual({ x: 0, y: 1 });
  });
});

describe("the aim (WR2)", () => {
  it("pointing at the bar puts the cursor just past the screen's edge on the bar's side", () => {
    const centre = [{ x: 411, y: 384 }, { x: 612, y: 384 }];
    const below = screenPoint(new AimReader().read(centre)!, TV, "below");
    expect(below.x).toBeCloseTo(TV.width / 2, 0);
    expect(below.y).toBeGreaterThan(TV.height);
    const above = screenPoint(new AimReader().read(centre)!, TV, "above");
    expect(above.y).toBeLessThan(0);
  });

  it("is the inverse of the fake remote's spots, at any roll", () => {
    for (const roll of [0, 0.3, -0.5]) {
      for (const point of [{ x: 100, y: 80 }, { x: 960, y: 540 }, { x: 1800, y: 1000 }]) {
        const aim = new AimReader().read(spotsFor(point, TV, "below", { roll }))!;
        const back = screenPoint(aim, TV, "below");
        expect(Math.abs(back.x - point.x)).toBeLessThan(5);
        expect(Math.abs(back.y - point.y)).toBeLessThan(5);
      }
    }
  });

  it("turning the remote in the hand does not move the cursor", () => {
    const point = { x: 600, y: 300 };
    const straight = screenPoint(new AimReader().read(spotsFor(point, TV, "below"))!, TV, "below");
    const turned = screenPoint(new AimReader().read(spotsFor(point, TV, "below", { roll: 0.6 }))!, TV, "below");
    expect(Math.abs(turned.x - straight.x)).toBeLessThan(5);
    expect(Math.abs(turned.y - straight.y)).toBeLessThan(5);
  });

  it("the whole screen is in the camera's view, with the bar below or above", () => {
    for (const bar of ["below", "above"] as const) {
      for (const point of [{ x: 0, y: 0 }, { x: TV.width, y: 0 }, { x: 0, y: TV.height }, { x: TV.width, y: TV.height }]) {
        for (const spot of spotsFor(point, TV, bar, { apart: 150 })) {
          expect(spot.x).toBeGreaterThanOrEqual(0);
          expect(spot.x).toBeLessThan(1024);
          expect(spot.y).toBeGreaterThanOrEqual(0);
          expect(spot.y).toBeLessThan(768);
        }
      }
    }
    expect(REACH).toBeLessThan(1024);
  });

  it("with one light out of view, places the other from the last pair", () => {
    const reader = new AimReader();
    const pair = spotsFor({ x: 900, y: 500 }, TV, "below");
    const both = reader.read(pair)!;
    const one = reader.read([pair[1]!])!; // the left one went out of view
    expect(one.mid.x).toBeCloseTo(both.mid.x, 0);
    expect(one.mid.y).toBeCloseTo(both.mid.y, 0);
    expect(new AimReader().read([pair[0]!])).toBeNull(); // one light and no pair seen yet: nowhere
  });
});

describe("the cursor (WR2)", () => {
  it("goes when the remote points away for a moment, and comes back where it points", () => {
    const pointer = new Pointer();
    const spots = spotsFor({ x: 500, y: 400 }, TV, "below");
    expect(pointer.feed(spots, 0, TV, "below")).not.toBeNull();
    expect(pointer.feed([], 100, TV, "below")).not.toBeNull(); // a blink: still there
    expect(pointer.feed([], 100 + HIDE_AFTER_MS + 1, TV, "below")).toBeNull();
    const back = pointer.feed(spotsFor({ x: 1500, y: 200 }, TV, "below"), 1000, TV, "below")!;
    expect(Math.abs(back.x - 1500)).toBeLessThan(5); // not dragged from where it was
  });

  it("follows a move, and settles where the remote stops", () => {
    const pointer = new Pointer();
    let point = pointer.feed(spotsFor({ x: 200, y: 200 }, TV, "below"), 0, TV, "below")!;
    for (let t = 10; t <= 600; t += 10) point = pointer.feed(spotsFor({ x: 1200, y: 700 }, TV, "below"), t, TV, "below")!;
    expect(Math.abs(point.x - 1200)).toBeLessThan(10);
    expect(Math.abs(point.y - 700)).toBeLessThan(10);
  });

  it("keeps up with a fast sweep of the hand: the owner's recording (WR0) through the cursor", () => {
    // A quick circle round the laptop screen, about 1,000 pixels a second at the television's size. The cursor
    // stays close behind it: smoothing that holds a still hand steady must not make a moving one lag. (Holding still
    // is measured on a recording of a still remote, WR2's own.)
    const pointer = new Pointer();
    const reader = new AimReader();
    const behind: number[] = [];
    for (const r of recorded.reports) {
      const bytes = Uint8Array.from(r.hex.match(/../gu)!.map((h) => Number.parseInt(h, 16)));
      const { spots } = decodeReport37(bytes);
      const aim = reader.read(spots);
      const out = pointer.feed(spots, r.t, TV, "below");
      if (aim === null || out === null) continue;
      const raw = screenPoint(aim, TV, "below");
      behind.push(Math.hypot(out.x - raw.x, out.y - raw.y));
    }
    behind.sort((a, b) => a - b);
    expect(behind.length).toBeGreaterThan(250);
    expect(behind[Math.floor(behind.length / 2)]).toBeLessThan(20);
    expect(behind[Math.floor(behind.length * 0.9)]).toBeLessThan(80);
  });
});
