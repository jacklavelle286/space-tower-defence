// The shared camera (PG4, scope §3.3): one astronaut followed a little ahead; two framed together, zoomed out as they
// spread and back in as they come together, never past MAX_ROWS.
import { describe, expect, it } from "vitest";
import { framing, MAX_ROWS, VIEW_ROWS } from "./camera";
import { HERO_H, HERO_W, heroAt } from "./hero";
import { SPREAD } from "./world";

const WIDE = 16 / 9;

describe("the camera", () => {
  it("follows one astronaut a little ahead of where it faces, at the usual size", () => {
    const hero = heroAt(10, 5);
    const ahead = framing([hero], WIDE);
    expect(ahead.rows).toBe(VIEW_ROWS);
    expect(ahead.x).toBeGreaterThan(hero.x + HERO_W / 2);
    const back = framing([{ ...hero, facing: -1 }], WIDE);
    expect(back.x).toBeLessThan(hero.x + HERO_W / 2);
  });

  it("looks at the point between two, at the usual size while they are close", () => {
    const a = heroAt(10, 5);
    const b = heroAt(14, 5);
    const f = framing([a, b], WIDE);
    expect(f.x).toBeCloseTo((a.x + b.x) / 2 + HERO_W / 2);
    expect(f.y).toBeCloseTo(a.y + HERO_H / 2 - 1);
    expect(f.rows).toBe(VIEW_ROWS);
  });

  it("zooms out as they spread, enough to show both, and no further than MAX_ROWS", () => {
    const a = heroAt(10, 5);
    const rows = [16, 20, 24, 28].map((col) => framing([a, heroAt(col, 5)], WIDE).rows);
    expect(rows[0]).toBe(VIEW_ROWS);
    expect(rows[2]!).toBeGreaterThan(rows[1]!);
    // Both astronauts inside the view at the widest they can be apart (SPREAD, then one is carried).
    const far = framing([a, heroAt(10 + SPREAD, 5)], WIDE);
    expect(far.rows).toBeLessThanOrEqual(MAX_ROWS);
    const halfWidth = (far.rows * WIDE) / 2;
    expect(far.x - halfWidth).toBeLessThan(a.x);
    expect(far.x + halfWidth).toBeGreaterThan(10 + SPREAD + HERO_W);
    expect(framing([a, heroAt(60, 5)], WIDE).rows).toBe(MAX_ROWS);
  });

  it("zooms out for two far apart up and down too", () => {
    expect(framing([heroAt(10, 2), heroAt(11, 14)], WIDE).rows).toBeGreaterThan(VIEW_ROWS);
  });
});
