// PG2A's moves (scope §3.5): sprint, the double jump, the spin and the zoom down, as plain functions; and the tougher
// aliens' hits.
import { describe, expect, it } from "vitest";
import { ALIEN_W, alienAt, hit, HURT_MS, isHere, touch } from "./aliens";
import { DEFAULT_FEEL } from "./feel";
import {
  DOUBLE_JUMP_HEIGHT,
  type Hero,
  HERO_H,
  heroAt,
  JumpTiming,
  type Moves,
  NO_MOVES,
  POUND_HANG_MS,
  pounding,
  SPIN_MS,
  SPIN_REST_MS,
  SPRINT,
  spinning,
  stepHero,
  type StepEvents,
} from "./hero";
import { parseLevel } from "./level";

const STEP = 1 / 120;
const TALL = [...Array.from({ length: 10 }, () => ".".repeat(40)), ".S" + ".".repeat(38), "#".repeat(40)];

/** Plays `seconds` from `hero` with the moves `at(t)`; the highest point and every step's events. */
function play(hero: Hero, seconds: number, at: (t: number) => Moves, rows = TALL) {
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

const start = () => heroAt(1, 10);

describe("sprint", () => {
  it("held, the top speed is SPRINT times the run", () => {
    const run = play(start(), 1, () => ({ left: false, right: true, jump: false }));
    const sprint = play(start(), 1, () => ({ left: false, right: true, jump: false, sprint: true }));
    expect(run.hero.vx).toBeCloseTo(DEFAULT_FEEL.runSpeed);
    expect(sprint.hero.vx).toBeCloseTo(DEFAULT_FEEL.runSpeed * SPRINT);
    expect(sprint.hero.x).toBeGreaterThan(run.hero.x + 1.5);
  });
});

describe("the double jump", () => {
  // Jump held to 0.5 s; a second press at 0.4 s, near the top of the first.
  const second = (t: number): Moves => ({ left: false, right: false, jump: t < 0.3 || (t > 0.4 && t < 0.7) });

  it("a second press in the air jumps again, up to the first jump's height and DOUBLE_JUMP_HEIGHT more", () => {
    const one = play(start(), 2, (t) => ({ left: false, right: false, jump: t < 0.3 }));
    const two = play(start(), 2, second);
    expect(two.count("doubled")).toBe(1);
    expect(one.top - two.top).toBeGreaterThan(DOUBLE_JUMP_HEIGHT * 0.6);
    expect(start().y - two.top).toBeLessThan(DEFAULT_FEEL.jumpHeight + DOUBLE_JUMP_HEIGHT + 0.1);
  });

  it("only once until it lands, then again", () => {
    // Presses at 0.4, 0.55 and 0.7 s in the air: one double jump; after landing, a jump and a double jump again.
    const presses = (t: number) => t < 0.3 || (t > 0.4 && t < 0.45) || (t > 0.55 && t < 0.6) || (t > 0.7 && t < 0.75);
    const first = play(start(), 2.5, (t) => ({ left: false, right: false, jump: presses(t) || (t > 2 && t < 2.3) || (t > 2.4 && t < 2.45) }));
    expect(first.count("doubled")).toBe(2);
    expect(first.count("jumped")).toBe(2);
  });

  it("a press just before landing is the next jump's early press, not a double jump (PG0's buffer kept)", () => {
    // Up, then down; pressed again 0.05 s before landing.
    const probe = play(start(), 2, (t) => ({ left: false, right: false, jump: t < 0.3 }));
    const landedAt = probe.events.findIndex((e, i) => i > 10 && e.landed) * STEP;
    const late = play(start(), 2, (t) => ({ left: false, right: false, jump: t < 0.3 || (t > landedAt - 0.05 && t < landedAt + 0.02) }));
    expect(late.count("doubled")).toBe(0);
    expect(late.count("jumped")).toBe(2);
  });
});

describe("the spin", () => {
  it("starts on a new ask, lasts SPIN_MS, then rests before the next", () => {
    const shake = (t: number) => ({ ...NO_MOVES, spin: t < 0.05 || (t > 0.5 && t < 0.55) || (t > 1.2 && t < 1.25) });
    const r = play(start(), 1.5, shake);
    // At 0, not at 0.5 (still resting: SPIN_MS + SPIN_REST_MS is a second), again at 1.2.
    expect(SPIN_MS + SPIN_REST_MS).toBe(1000);
    expect(r.count("spun")).toBe(2);
  });

  it("held, it spins once, not over and over", () => {
    const r = play(start(), 3, () => ({ ...NO_MOVES, spin: true }));
    expect(r.count("spun")).toBe(1);
  });

  it("in the air it floats a little: the fall is slower while spinning", () => {
    const fall = (spin: boolean) => {
      const hero = heroAt(1, 0);
      play(hero, 0.3, () => ({ ...NO_MOVES, spin }));
      return hero.y;
    };
    expect(fall(true)).toBeLessThan(fall(false) - 0.3);
  });

  it("hits an alien within reach, which goes if it takes one hit", () => {
    const hero = start();
    const alien = alienAt({ col: 2, row: 10, hits: 1 });
    hero.x = alien.x - 1.1;
    hero.spinUntil = 500;
    expect(spinning(hero, 100)).toBe(true);
    expect(touch(hero, hero.y + HERO_H, alien, 100)).toBe("spin");
    expect(hit(alien, 1, 100)).toBe(true);
    expect(isHere(alien, 200)).toBe(false);
  });
});

describe("the zoom down", () => {
  it("in the air: stops for a moment, then drops fast and straight, and lands", () => {
    // Jump right, and ask for the zoom down at its top.
    const r = play(start(), 2, (t) => ({ left: false, right: true, jump: t < 0.3, pound: t > 0.35 && t < 0.4 }));
    const began = r.events.findIndex((e) => e.pound);
    expect(began).toBeGreaterThan(0);
    expect(r.count("pounded")).toBe(1);
    expect(pounding(r.hero)).toBe(false);
    expect(r.hero.onGround).toBe(true);
  });

  it("does nothing on the ground", () => {
    expect(play(start(), 0.5, () => ({ ...NO_MOVES, pound: true })).count("pound")).toBe(0);
  });

  it("drops faster than a fall, with no steering", () => {
    const hero = heroAt(5, 0);
    const level = parseLevel(TALL);
    const timing = new JumpTiming();
    stepHero(hero, { ...NO_MOVES, pound: true }, STEP, 0, level, DEFAULT_FEEL, timing);
    const x = hero.x;
    let t = 0;
    while (t < POUND_HANG_MS / 1000 + 0.1) {
      t += STEP;
      stepHero(hero, { left: true, right: false, jump: false, pound: true }, STEP, t * 1000, level, DEFAULT_FEEL, timing);
    }
    expect(hero.x).toBe(x);
    expect(hero.vy).toBeGreaterThan(DEFAULT_FEEL.maxFall);
  });
});

describe("tougher aliens", () => {
  it("one of 3 hits flashes after each of the first two, then goes, and comes back whole", () => {
    const alien = alienAt({ col: 3, row: 10, hits: 3 });
    expect(hit(alien, 1, 0)).toBe(false);
    expect(alien.hitsLeft).toBe(2);
    expect(alien.hurtUntil).toBe(HURT_MS);
    expect(hit(alien, 2, 1000)).toBe(true);
    expect(alien.hitsLeft).toBe(3);
  });

  it("cannot be hit again, or bump, while it flashes", () => {
    const alien = alienAt({ col: 3, row: 10, hits: 2 });
    hit(alien, 1, 0);
    const hero = heroAt(3, 10);
    hero.x = alien.x - 0.2;
    expect(touch(hero, hero.y + HERO_H, alien, 100)).toBeNull();
    expect(touch(hero, hero.y + HERO_H, alien, HURT_MS + 1)).toBe("bump");
    expect(ALIEN_W).toBeGreaterThan(0);
  });
});
