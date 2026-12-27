// PG3's boss (scope §3.2): Queen Bubbla walks and hops about her arena behind her bubble; each shield crystal's
// question weakens it; with it down, three jumps on her win and the airlock opens.
import { describe, expect, it } from "vitest";
import { BEATEN_MS, BOSS_HITS, BOSS_HURT_MS, MOVES, SHIELD } from "./boss";
import { type Moves, NO_MOVES } from "./hero";
import { parseLevel } from "./level";
import { LEVELS } from "./levels";
import { HEARTS, SHIELD_GAP_MS, STEP, World, type WorldEvent } from "./world";

const ARENA = [
  "#..........................#",
  "#..........................#",
  "#..........................#",
  "#..........................#",
  "#........k.........k.......#",
  "#..........................#",
  "#S.B.......................#",
  "####.......................#",
  "####.......k.......X.....E.#",
  "############################",
];

function run(world: World, seconds: number, at: (t: number) => Moves = () => NO_MOVES): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let i = 0; i < seconds * 120; i += 1) events.push(...world.step(at(i * STEP)));
  return events;
}

const arena = () => new World(parseLevel(ARENA), undefined, [], "bubbla");

/** Player 1 dropped onto the boss's head from a little above. */
function dropOnBoss(world: World): WorldEvent[] {
  const boss = world.boss!;
  const hero = world.hero;
  hero.x = boss.x + boss.w / 2 - hero.w / 2;
  hero.y = boss.y - hero.h - 0.6;
  hero.vx = 0;
  hero.vy = 0;
  hero.onGround = false;
  const events: WorldEvent[] = [];
  for (let i = 0; i < 60 && !events.some((e) => e.kind.startsWith("boss") && e.kind !== "bossHop"); i += 1) {
    events.push(...world.step(NO_MOVES));
    // Keep it under the falling astronaut.
    hero.x = boss.x + boss.w / 2 - hero.w / 2;
  }
  return events;
}

/** Each shield crystal's question asked and ended, in turn. */
function shieldDown(world: World): void {
  for (let n = 0; n < SHIELD; n += 1) {
    run(world, SHIELD_GAP_MS / 1000 + 0.1);
    const c = world.shieldCrystal!;
    world.placeAt(c.cell.col, c.cell.row);
    world.step(NO_MOVES);
    expect(world.waiting?.kind).toBe("shield");
    world.weakenShield();
  }
}

describe("the boss (PG3)", () => {
  it("walks to and fro, turning at the walls and never climbing the start's ledge, and hops now and then", () => {
    const world = arena();
    const boss = world.boss!;
    expect(boss.facing).toBe(-1);
    let least = boss.x;
    let most = boss.x;
    let hops = 0;
    for (let i = 0; i < 40 * 120; i += 1) {
      hops += world.step(NO_MOVES).filter((e) => e.kind === "bossHop").length;
      world.placeAt(1, 6); // the astronaut out of the way, on the ledge
      least = Math.min(least, boss.x);
      most = Math.max(most, boss.x);
      if (boss.onGround) expect(boss.y + boss.h).toBeCloseTo(9, 5); // only ever standing on the floor, never the ledge (row 7)
    }
    expect(least).toBeGreaterThanOrEqual(4 - 0.01);
    expect(most + boss.w).toBeLessThanOrEqual(27 + 0.01);
    expect(most - least).toBeGreaterThan(15);
    expect(hops).toBeGreaterThanOrEqual(Math.floor((40 * 1000) / MOVES.bubbla.hopMs) - 1);
  });

  it("with the shield up, a jump on it bounces off and does nothing", () => {
    const world = arena();
    const events = dropOnBoss(world);
    expect(events.map((e) => e.kind)).toContain("bossShield");
    expect(world.boss!.hits).toBe(BOSS_HITS);
    expect(world.hero.vy).toBeLessThan(0);
    expect(world.hearts).toBe(HEARTS);
  });

  it("touched any other way, it bumps: the helmet, then the power-up, then a heart, as an alien does", () => {
    const world = arena();
    world.give("helmet");
    world.give("plasma");
    const boss = world.boss!;
    const kinds: string[] = [];
    for (let n = 0; n < 3; n += 1) {
      run(world, 1);
      world.hero.x = boss.x - world.hero.w + 0.3;
      world.hero.y = boss.y + boss.h - world.hero.h;
      world.hero.vy = 0;
      for (let i = 0; i < 20 && !kinds.includes(["guardGone", "powerLost", "bump"][n]!); i += 1) kinds.push(...world.step(NO_MOVES).map((e) => e.kind));
    }
    expect(kinds).toContain("guardGone");
    expect(kinds).toContain("powerLost");
    expect(kinds).toContain("bump");
    expect(world.hearts).toBe(HEARTS - 1);
  });

  it("the star shield bounces off it, no bump", () => {
    const world = arena();
    world.give("star");
    const boss = world.boss!;
    world.hero.x = boss.x - world.hero.w + 0.3;
    world.hero.y = boss.y + boss.h - world.hero.h;
    const kinds = run(world, 0.2).map((e) => e.kind);
    expect(kinds).toContain("bossBounce");
    expect(kinds).not.toContain("bump");
    expect(world.hearts).toBe(HEARTS);
  });
});

describe("the shield crystals (PG3)", () => {
  it("one shows at a time, in turn: touched, it asks; its question's end weakens the shield, and the next shows a moment later", () => {
    const world = arena();
    const first = world.shieldCrystal!;
    expect(first.index).toBe(0);
    world.placeAt(first.cell.col, first.cell.row);
    const events = run(world, 0.1);
    expect(events).toContainEqual({ kind: "shield", index: 0 });
    expect(world.waiting).toEqual({ kind: "shield", index: 0, player: 0 });
    expect(world.still).toBe(true);
    expect(world.weakenShield()).toEqual({ kind: "shieldWeaker", left: SHIELD - 1 });
    expect(world.waiting).toBeNull();
    expect(world.shieldCrystal).toBeNull();
    run(world, SHIELD_GAP_MS / 1000 + 0.05);
    expect(world.shieldCrystal?.index).toBe(1);
  });

  it("three questions take the shield down; then none shows", () => {
    const world = arena();
    shieldDown(world);
    expect(world.boss!.shield).toBe(0);
    run(world, SHIELD_GAP_MS / 1000 + 0.1);
    expect(world.shieldCrystal).toBeNull();
    expect(world.weakenShield()).toBeNull();
  });

  it("with two astronauts, they take turns at them (the first is player 1's)", () => {
    const world = arena();
    world.join();
    expect(world.shieldTurn).toBe(0);
    world.weakenShield();
    expect(world.shieldTurn).toBe(1);
    world.weakenShield();
    expect(world.shieldTurn).toBe(0);
  });
});

describe("beating the boss (PG3)", () => {
  it("with the shield down, three jumps on it beat it, each a little apart; then the airlock opens", () => {
    const world = arena();
    // The airlock is shut while the boss stands.
    world.placeAt(26, 8);
    expect(run(world, 0.2).map((e) => e.kind)).not.toContain("end");
    shieldDown(world);
    const boss = world.boss!;
    const hits: WorldEvent[] = [];
    for (let n = 0; n < BOSS_HITS; n += 1) {
      hits.push(...dropOnBoss(world).filter((e) => e.kind === "bossHit" || e.kind === "bossBeaten"));
      // Straight away again: it is flashing, and just bounces the astronaut.
      if (n === 0) expect(dropOnBoss(world).map((e) => e.kind)).toContain("bossBounce");
      run(world, BOSS_HURT_MS / 1000);
    }
    expect(hits).toEqual([
      { kind: "bossHit", left: 2 },
      { kind: "bossHit", left: 1 },
      { kind: "bossBeaten" },
    ]);
    expect(boss.beatenAt).not.toBeNull();
    run(world, BEATEN_MS / 1000);
    world.placeAt(26, 8);
    expect(run(world, 0.2).map((e) => e.kind)).toContain("end");
  });

  it.each([
    ["moon-boss", "bubbla"],
    ["ice-boss", "clank"],
    ["mars-boss", "glorp"],
  ] as const)("the arena %s is %s's (PG3, PG6, PG7)", (id, kind) => {
    const info = LEVELS.find((l) => l.id === id)!;
    const world = new World(info.level, undefined, info.pods, info.boss!);
    expect(world.boss?.kind).toBe(kind);
    expect(world.boss?.w).toBe(MOVES[kind].w);
    expect(world.shieldCrystal).not.toBeNull();
  });
});
