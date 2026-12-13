import { describe, expect, it } from "vitest";
import { ALIEN_AWAY_MS, alienAt, isHere, stepAlien, touch, whoosh } from "./aliens";
import { DEFAULT_FEEL, type Feel, jumpSpeed, parseFeel } from "./feel";
import { BUMP_MS, bump, type Hero, heroAt, HERO_H, JumpTiming, type Moves, NO_MOVES, stepHero } from "./hero";
import { parseLevel, solidAt } from "./level";

const STEP = 1 / 120;

/** Plays `seconds` of the level from `hero`, with the moves `at(t)` (t in seconds); returns the hero and its highest
 *  point (smallest y) and every event. */
function play(rows: string[], hero: Hero, seconds: number, at: (t: number) => Moves, feel: Feel = DEFAULT_FEEL) {
  const level = parseLevel(rows);
  const timing = new JumpTiming();
  let top = hero.y;
  let jumps = 0;
  let fellBack = 0;
  for (let i = 0; i < seconds * 120; i += 1) {
    const t = i * STEP;
    const e = stepHero(hero, at(t), STEP, t * 1000, level, feel, timing);
    top = Math.min(top, hero.y);
    if (e.jumped) jumps += 1;
    if (e.fellBack) fellBack += 1;
  }
  return { hero, top, jumps, fellBack, level };
}

const still = () => NO_MOVES;
const right: Moves = { left: false, right: true, jump: false };
const jump: Moves = { left: false, right: false, jump: true };

const FLAT = ["..........", "..........", "..........", "..........", ".S........", "##########"];

describe("the feel's numbers", () => {
  it("a jump's speed reaches its height (v² = 2gh)", () => {
    const v = jumpSpeed(DEFAULT_FEEL);
    expect((v * v) / (2 * DEFAULT_FEEL.gravity)).toBeCloseTo(DEFAULT_FEEL.jumpHeight);
  });

  it("numbers read back are kept inside their ranges; anything missing or wrong is the default", () => {
    const feel = parseFeel({ runSpeed: 99, jumpHeight: "high", gravity: 20 });
    expect(feel.runSpeed).toBe(10);
    expect(feel.jumpHeight).toBe(DEFAULT_FEEL.jumpHeight);
    expect(feel.gravity).toBe(20);
    expect(parseFeel(null)).toEqual(DEFAULT_FEEL);
  });
});

describe("a level in text", () => {
  it("knows its start, aliens and end, and its edges", () => {
    const level = parseLevel(["S.a.E", "#####"]);
    expect(level.start).toEqual({ col: 0, row: 0 });
    expect(level.aliens).toEqual([{ col: 2, row: 0, hits: 1 }]);
    expect(level.end).toEqual({ col: 4, row: 0 });
    expect(solidAt(level, -1, 0)).toBe(true); // the left edge is a wall
    expect(solidAt(level, 0, 2)).toBe(false); // below is a fall
  });

  it("refuses ragged rows, unknown characters and a missing start", () => {
    expect(() => parseLevel(["S..", "##"])).toThrow(/wide/u);
    expect(() => parseLevel(["S.?", "###"])).toThrow(/character/u);
    expect(() => parseLevel(["...", "###"])).toThrow(/start/u);
  });
});

describe("the astronaut moves (PG0)", () => {
  it("stands still on the ground", () => {
    const { hero } = play(FLAT, heroAt(1, 4), 2, still);
    expect(hero.onGround).toBe(true);
    expect(hero.y + HERO_H).toBeCloseTo(5);
    expect(hero.vx).toBe(0);
  });

  it("runs up to its top speed, and a wall stops it", () => {
    const level = ["..........", ".S......#.", "##########"];
    const { hero } = play(level, heroAt(1, 1), 0.4, () => right);
    expect(hero.vx).toBeCloseTo(DEFAULT_FEEL.runSpeed);
    const after = play(level, heroAt(1, 1), 3, () => right).hero;
    expect(after.x + 0.7).toBeCloseTo(8);
    expect(after.onGround).toBe(true);
  });

  it("a held jump reaches its height and lands again; a tap is a smaller hop", () => {
    const held = play(FLAT, heroAt(1, 4), 2, () => jump);
    const start = 5 - HERO_H;
    expect(start - held.top).toBeGreaterThan(DEFAULT_FEEL.jumpHeight - 0.1);
    expect(start - held.top).toBeLessThan(DEFAULT_FEEL.jumpHeight + 0.1);
    expect(held.hero.onGround).toBe(true);
    expect(held.jumps).toBeGreaterThanOrEqual(1); // held on landing: one jump per press, not a bunny hop
    const tapped = play(FLAT, heroAt(1, 4), 2, (t) => (t < 0.05 ? jump : NO_MOVES));
    expect(start - tapped.top).toBeLessThan((start - held.top) / 2);
  });

  it("holding jump does not jump again on landing: one press, one jump", () => {
    const { jumps } = play(FLAT, heroAt(1, 4), 3, () => jump);
    expect(jumps).toBe(1);
  });

  it("jumps just after running off an edge (the grace period), but not long after", () => {
    const ledge = ["..........", "..........", "..........", ".S........", "###.......", "###.......", "##########"];
    // Find when the astronaut leaves the ledge, then press jump a little after.
    const level = parseLevel(ledge);
    const leaves = (() => {
      const hero = heroAt(1, 3);
      const timing = new JumpTiming();
      for (let i = 0; i < 240; i += 1) {
        stepHero(hero, right, STEP, i * STEP * 1000, level, DEFAULT_FEEL, timing);
        if (!hero.onGround) return i;
      }
      return -1;
    })();
    expect(leaves).toBeGreaterThan(0);
    const tryJump = (delaySteps: number) => {
      const hero = heroAt(1, 3);
      const timing = new JumpTiming();
      let jumped = false;
      for (let i = 0; i < 240; i += 1) {
        const pressing = i >= leaves + delaySteps;
        const e = stepHero(hero, { left: false, right: true, jump: pressing }, STEP, i * STEP * 1000, level, DEFAULT_FEEL, timing);
        jumped ||= e.jumped;
      }
      return jumped;
    };
    expect(tryJump(Math.floor((DEFAULT_FEEL.coyoteMs / 1000) * 120) - 2)).toBe(true);
    expect(tryJump(Math.ceil((DEFAULT_FEEL.coyoteMs / 1000) * 120) + 4)).toBe(false);
  });

  it("a jump pressed just before landing happens on landing", () => {
    const level = parseLevel(FLAT);
    const hero = heroAt(1, 0); // dropped from up high
    const timing = new JumpTiming();
    let landedAt = -1;
    // First drop and find the landing step.
    const probe = heroAt(1, 0);
    const probeTiming = new JumpTiming();
    for (let i = 0; i < 240 && landedAt < 0; i += 1) if (stepHero(probe, NO_MOVES, STEP, i * STEP * 1000, level, DEFAULT_FEEL, probeTiming).landed) landedAt = i;
    const pressAt = landedAt - Math.floor((DEFAULT_FEEL.bufferMs / 1000) * 120) + 3;
    let jumped = false;
    for (let i = 0; i < landedAt + 5; i += 1) {
      const e = stepHero(hero, { left: false, right: false, jump: i >= pressAt && i < pressAt + 2 }, STEP, i * STEP * 1000, level, DEFAULT_FEEL, timing);
      jumped ||= e.jumped && i >= landedAt;
    }
    expect(jumped).toBe(true);
  });

  it("jumps up through a platform and stands on it", () => {
    const rows = ["......", "......", "..--..", "......", ".S....", "######"];
    // Under the platform at x 2-3: start at column 2.
    const { hero } = play(rows, heroAt(2, 4), 2, (t) => (t < 0.6 ? jump : NO_MOVES));
    expect(hero.onGround).toBe(true);
    expect(hero.y + HERO_H).toBeCloseTo(2);
  });

  it("bumps its head on solid ground above", () => {
    const rows = ["......", "......", "######", "......", ".S....", "######"];
    const { top } = play(rows, heroAt(1, 4), 1, () => jump);
    expect(top).toBeCloseTo(3);
  });

  it("falling into a crater brings it back to where it last stood", () => {
    const rows = ["..........", ".S........", "####..####"];
    const { hero, fellBack } = play(rows, heroAt(1, 1), 3, (t) => (t < 0.7 ? right : NO_MOVES));
    expect(fellBack).toBe(1);
    expect(hero.x).toBeLessThan(4);
    expect(hero.y + HERO_H).toBeCloseTo(2);
  });

  it("with the starting numbers, climbs a step 3 tiles high but not 4, and clears a gap 3 tiles wide", () => {
    const climb = (h: number) => {
      // Ground on row 7; a wall h tiles high from column 5; the astronaut runs at it and jumps a little before.
      const rows = Array.from({ length: 8 }, (_, r) => (r === 7 ? "#".repeat(10) : `${r === 6 ? ".S" : ".."}...${r >= 7 - h ? "#####" : "....."}`));
      const { hero } = play(rows, heroAt(1, 6), 2.5, (t) => ({ left: false, right: true, jump: t > 0.4 }));
      return hero.x > 5;
    };
    expect(climb(3)).toBe(true);
    expect(climb(4)).toBe(false);
    const gap = ["............", "............", "............", ".S..........", "####...#####"];
    const { fellBack, hero } = play(gap, heroAt(1, 3), 2, (t) => ({ left: false, right: true, jump: t > 0.35 && t < 0.8 }));
    expect(fellBack).toBe(0);
    expect(hero.x).toBeGreaterThan(7);
  });
});

describe("aliens (PG0)", () => {
  const rows = ["..........", "....a.....", "..####....", ".S........", "##########"];

  it("patrol their platform and turn at its edge", () => {
    const level = parseLevel(rows);
    const alien = alienAt(level.aliens[0] ?? { col: 0, row: 0, hits: 1 });
    let least = alien.x;
    let most = alien.x;
    for (let i = 0; i < 1200; i += 1) {
      stepAlien(alien, STEP, i * STEP * 1000, level);
      least = Math.min(least, alien.x);
      most = Math.max(most, alien.x);
    }
    expect(least).toBeGreaterThanOrEqual(2);
    expect(most + 0.8).toBeLessThanOrEqual(6);
    expect(most - least).toBeGreaterThan(2);
  });

  it("landed on from above, an alien whooshes away and comes back; walked into, it bumps the astronaut", () => {
    const alien = alienAt({ col: 3, row: 3, hits: 1 });
    const falling: Hero = { ...heroAt(3, 2), y: alien.y - HERO_H + 0.1, vy: 5 };
    expect(touch(falling, alien.y - 0.05, alien, 0)).toBe("stomp");
    whoosh(alien, 0);
    expect(isHere(alien, ALIEN_AWAY_MS - 1)).toBe(false);
    expect(touch(falling, alien.y - 0.05, alien, 10)).toBeNull();
    expect(isHere(alien, ALIEN_AWAY_MS)).toBe(true);

    const walking: Hero = { ...heroAt(3, 3), vy: 0 };
    expect(touch(walking, walking.y + HERO_H, alien, ALIEN_AWAY_MS)).toBe("bump");
    bump(walking, alien.x + 0.4, ALIEN_AWAY_MS);
    expect(touch(walking, walking.y + HERO_H, alien, ALIEN_AWAY_MS + BUMP_MS - 1)).toBeNull(); // flashing: no second bump
  });

  it("a bumped astronaut is pushed away and up, and does not answer the controls for a moment", () => {
    const level = parseLevel(FLAT);
    const hero = heroAt(3, 4);
    bump(hero, 10, 0);
    expect(hero.vx).toBeLessThan(0);
    expect(hero.vy).toBeLessThan(0);
    const timing = new JumpTiming();
    stepHero(hero, { left: false, right: true, jump: true }, STEP, 10, level, DEFAULT_FEEL, timing);
    expect(hero.vx).toBeLessThan(0);
  });
});
