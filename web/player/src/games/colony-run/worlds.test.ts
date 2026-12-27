// PG6's and PG7's worlds (the owner's choice, PD30, PD31): the ice moon's slippery ice and icicles and its boss Clank;
// Mars's lava geysers and its boss the Great Glorp; and each world's own pictures.
import { describe, expect, it } from "vitest";
import { BOSS_ART, bossLook, levelArt, MOON, PIECES, WORLD_ART } from "./art";
import { MOVES, SHIELD } from "./boss";
import { DEFAULT_FEEL } from "./feel";
import { heroAt, JumpTiming, type Moves, NO_MOVES, stepHero } from "./hero";
import { parseLevel } from "./level";
import { LEVELS } from "./levels";
import { GEYSER_ERUPT_MS, GEYSER_QUIET_MS, GEYSER_RUMBLE_MS, geyserPhase, ICICLE_BACK_MS, ICICLE_SHAKE_MS } from "./pieces";
import { tileFor } from "./tiles";
import { HEARTS, STEP, World, type WorldEvent } from "./world";

const W = 40;
const sky = (n: number) => Array.from({ length: n }, () => ".".repeat(W));
const ground = "#".repeat(W);
const row = (text: string, at = 0) => (".".repeat(at) + text + ".".repeat(W)).slice(0, W);

function run(world: World, seconds: number, at: (t: number) => Moves = () => NO_MOVES): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let i = 0; i < seconds * 120; i += 1) events.push(...world.step(at(i * STEP)));
  return events;
}

/** How far the astronaut slides after running right for a second and letting go, on a floor of `floor`. */
function slide(floor: string): number {
  const level = parseLevel([...sky(8), row("S"), floor, ground]);
  const hero = heroAt(level.start.col, level.start.row);
  const timing = new JumpTiming();
  for (let i = 0; i < 120; i += 1) stepHero(hero, { ...NO_MOVES, right: true }, STEP, i * STEP * 1000, level, DEFAULT_FEEL, timing);
  const from = hero.x;
  for (let i = 120; i < 360; i += 1) stepHero(hero, NO_MOVES, STEP, i * STEP * 1000, level, DEFAULT_FEEL, timing);
  return hero.x - from;
}

describe("the ice moon's slippery ice (PG6)", () => {
  it("is solid to stand on, and the astronaut slides much further on it after letting go", () => {
    const rock = slide(ground);
    const ice = slide("i".repeat(W));
    expect(rock).toBeLessThan(0.6);
    expect(ice).toBeGreaterThan(rock * 3);
  });

  it("is drawn with the slippery tile, and the ground under it as ground inside", () => {
    const level = parseLevel([...sky(8), row("S"), "i".repeat(W), ground]);
    expect(tileFor(level, 5, 9, WORLD_ART.ice)).toBe(PIECES.slippery);
    expect([WORLD_ART.ice.groundFill, WORLD_ART.ice.groundFill2]).toContain(tileFor(level, 5, 10, WORLD_ART.ice));
  });
});

describe("the ice moon's icicles (PG6)", () => {
  // An icicle hangs under a ledge (row 5); the astronaut walks under it on the floor (row 9).
  const rows = [...sky(4), row("######", 8), row("y", 10), ...sky(3), row("S"), ground, ground];

  it("shakes once an astronaut passes under it, falls, bumps it (a heart), smashes, and grows back", () => {
    const world = new World(parseLevel(rows));
    expect(world.icicles).toHaveLength(1);
    world.placeAt(10, 9);
    const events = run(world, (ICICLE_SHAKE_MS + 700) / 1000);
    const kinds = events.map((e) => e.kind);
    expect(kinds).toContain("icicleFell");
    expect(kinds).toContain("icicleSmashed");
    expect(kinds).toContain("bump");
    expect(world.players[0]!.hearts).toBe(HEARTS - 1);
    expect(world.icicles[0]!.mode).toBe("away");
    world.placeAt(1, 9); // out from under it
    run(world, ICICLE_BACK_MS / 1000 + 0.1);
    expect(world.icicles[0]!.mode).toBe("hang");
  });

  it("left alone, just hangs", () => {
    const world = new World(parseLevel(rows));
    world.placeAt(1, 9);
    expect(run(world, 3).some((e) => e.kind === "icicleFell")).toBe(false);
    expect(world.icicles[0]!.mode).toBe("hang");
  });

  it("the star shield takes no bump from it", () => {
    const world = new World(parseLevel(rows));
    world.placeAt(10, 9);
    world.players[0]!.guard = "star";
    world.players[0]!.guardUntil = Number.POSITIVE_INFINITY;
    const events = run(world, (ICICLE_SHAKE_MS + 700) / 1000);
    expect(events.map((e) => e.kind)).toContain("icicleSmashed");
    expect(world.players[0]!.hearts).toBe(HEARTS);
  });
});

describe("Mars's lava geysers (PG7)", () => {
  it("are quiet, then rumble, then erupt, in turn, each a little after the one before", () => {
    expect(geyserPhase(0, 0)).toBe("quiet");
    expect(geyserPhase(0, GEYSER_QUIET_MS + 1)).toBe("rumble");
    expect(geyserPhase(0, GEYSER_QUIET_MS + GEYSER_RUMBLE_MS + 1)).toBe("erupt");
    expect(geyserPhase(0, GEYSER_QUIET_MS + GEYSER_RUMBLE_MS + GEYSER_ERUPT_MS + 1)).toBe("quiet");
    expect(geyserPhase(1, GEYSER_QUIET_MS + 1)).toBe("quiet");
  });

  it("an eruption throws an astronaut standing on one high up, and only there", () => {
    const world = new World(parseLevel([...sky(9), row("S.......g"), ground]));
    world.placeAt(8, 9);
    const start = world.hero.y;
    let top = start;
    const events: WorldEvent[] = [];
    for (let i = 0; i < ((GEYSER_QUIET_MS + GEYSER_RUMBLE_MS + GEYSER_ERUPT_MS) / 1000) * 120; i += 1) {
      events.push(...world.step(NO_MOVES));
      top = Math.min(top, world.hero.y);
    }
    expect(events.map((e) => e.kind)).toContain("geyser");
    expect(start - top).toBeGreaterThan(4);

    const away = new World(parseLevel([...sky(9), row("S.......g"), ground]));
    away.placeAt(3, 9);
    expect(run(away, 4).some((e) => e.kind === "geyser")).toBe(false);
  });
});

describe("Clank and the Great Glorp (PG6, PG7)", () => {
  const ARENA = [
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

  it("Clank never hops; he shakes, then charges faster than he walks, until a wall stops him", () => {
    const world = new World(parseLevel(ARENA), undefined, [], "clank");
    const boss = world.boss!;
    const seen: string[] = [];
    let fastest = 0;
    let ended = 0;
    for (let i = 0; i < 20 * 120; i += 1) {
      const x = boss.x;
      const was = boss.mode;
      seen.push(...world.step(NO_MOVES).map((e) => e.kind));
      if (was === "charge" && boss.mode === "walk") ended += 1;
      world.placeAt(1, 5);
      fastest = Math.max(fastest, Math.abs(boss.x - x) / STEP);
    }
    expect(seen).not.toContain("bossHop");
    expect(seen).toContain("bossWarn");
    expect(seen).toContain("bossCharge");
    expect(seen.indexOf("bossWarn")).toBeLessThan(seen.indexOf("bossCharge"));
    expect(fastest).toBeGreaterThan(MOVES.clank.speed * 2);
    expect(ended).toBeGreaterThanOrEqual(1); // a charge ends at a wall
  });

  it("the Great Glorp hops and charges both", () => {
    const world = new World(parseLevel(ARENA), undefined, [], "glorp");
    const seen: string[] = [];
    for (let i = 0; i < 20 * 120; i += 1) {
      seen.push(...world.step(NO_MOVES).map((e) => e.kind));
      world.placeAt(1, 5);
    }
    expect(seen).toContain("bossHop");
    expect(seen).toContain("bossCharge");
  });

  it("each arena's ledge is higher than its boss can hop", () => {
    for (const arena of LEVELS.filter((l) => l.boss !== null)) {
      expect(arena.level.boss!.row - arena.level.start.row, arena.id).toBeGreaterThan(MOVES[arena.boss!].hop);
    }
  });
});

describe("each world's pictures (PG6, PG7)", () => {
  it("each boss looks as its shield is: Clank's armour full, cracked, off; the Glorp armoured, bubbled, bare", () => {
    expect(bossLook("bubbla", SHIELD, false, false, false)).toBe(BOSS_ART.walk);
    expect(bossLook("bubbla", SHIELD, true, false, false)).toBe(BOSS_ART.wand);
    expect([SHIELD, 2, 1, 0].map((n) => bossLook("clank", n, false, false, false))).toEqual([BOSS_ART.clankFull, BOSS_ART.clankCracked, BOSS_ART.clankCracked, BOSS_ART.clankOff]);
    expect(bossLook("clank", 2, false, false, true)).toBe(BOSS_ART.clankPlatesFall);
    expect([SHIELD, 2, 1, 0].map((n) => bossLook("glorp", n, false, false, false))).toEqual([BOSS_ART.glorpArmoured, BOSS_ART.glorpBubbled, BOSS_ART.glorpBubbled, BOSS_ART.glorpDash]);
    expect(bossLook("glorp", SHIELD, false, true, false)).toBe(BOSS_ART.glorpDash);
  });

  it("a level loads its own world's layers and ground, not the others'", () => {
    const ice = levelArt("nova", "ice");
    expect(ice).toContain(WORLD_ART.ice.sky);
    expect(ice).toContain(WORLD_ART.ice.groundTop);
    expect(ice).not.toContain(MOON.sky);
    expect(ice).not.toContain(WORLD_ART.mars.groundTop);
    expect(ice).toContain(MOON.walkwayMid); // the colony's metal is shared
    expect(new Set(levelArt("nova")).size).toBeGreaterThan(new Set(ice).size);
  });
});
