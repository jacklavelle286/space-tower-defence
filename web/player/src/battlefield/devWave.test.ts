// The ?aliens= dev wave (Phase 26), the ?boss= dev waves (Phase 27) and the ?powers= dev charges (Phase 28) of the
// local battlefield.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseRuleset } from "@scd/game-core";
import { describe, expect, it } from "vitest";
import { astronautArt, bossArt } from "../game/assets";
import { DEV_MADE_ASTRONAUT, DEV_MADE_BOSS, devBossWaves, devPowers, devWave, simWaves, stressPlacements, stressWave, withDevMadeAstronaut, withDevMadeBoss } from "./devWave";

const rulesetFile = (v: string): unknown => JSON.parse(readFileSync(join(import.meta.dirname, "..", "..", "..", "..", "game-data", "ruleset", `${v}.json`), "utf8"));
const r3 = parseRuleset(rulesetFile("r3"));

describe("devWave", () => {
  it("all: two of every alien a wave may schedule, one group each, 3 s apart (Slimelets come out of Split Slimes)", () => {
    const wave = devWave(r3, "all", 3);
    expect(wave.wave).toBe(3);
    expect(wave.groups.map((g) => g.type)).toEqual(["blob", "craft", "flutter", "guard", "mite", "patch", "shell", "slime", "swarm"]);
    expect(wave.groups.every((g) => g.count === 2 && g.gap === 0.6)).toBe(true);
    expect(wave.groups.map((g) => g.at)).toEqual([0, 3, 6, 9, 12, 15, 18, 21, 24]);
  });

  it("a list: type:count, count 1 when left out", () => {
    expect(devWave(r3, "craft:2,slime", 3).groups).toEqual([
      { type: "craft", count: 2, at: 0, gap: 0.6 },
      { type: "slime", count: 1, at: 3, gap: 0.6 },
    ]);
  });

  it("refuses an unknown alien, a descendant-only alien and a bad count", () => {
    expect(() => devWave(r3, "ghost:1", 3)).toThrow(/no alien "ghost"/);
    expect(() => devWave(r3, "slimelet:2", 3)).toThrow(/only ever released/);
    expect(() => devWave(r3, "blob:0", 3)).toThrow(/must be 1 to 20/);
  });
});

describe("devBossWaves", () => {
  it("one boss: one wave, the boss 3 s in between two groups of Moon Blobs", () => {
    expect(devBossWaves(r3, "boss3", 4)).toEqual([
      {
        wave: 4,
        groups: [
          { type: "blob", count: 4, at: 0, gap: 1.5 },
          { type: "boss3", count: 1, at: 3, gap: 0 },
          { type: "blob", count: 4, at: 6, gap: 1.5 },
        ],
        hpMult: 1,
        speedMult: 1,
      },
    ]);
  });

  it("all: one wave per boss, numbered on from the first, one boss in each (C7)", () => {
    const waves = devBossWaves(r3, "all", 3);
    expect(waves.map((w) => w.wave)).toEqual([3, 4, 5, 6, 7]);
    expect(waves.map((w) => w.groups.filter((g) => g.type.startsWith("boss")).map((g) => g.type))).toEqual([["boss1"], ["boss2"], ["boss3"], ["boss4"], ["boss5"]]);
  });

  it("refuses a boss the ruleset does not have, and a ruleset with no bosses", () => {
    expect(() => devBossWaves(r3, "boss9", 3)).toThrow(/no boss "boss9"/);
    const r1 = parseRuleset(JSON.parse(readFileSync(join(import.meta.dirname, "..", "..", "..", "..", "game-data", "ruleset", "r1.json"), "utf8")));
    expect(() => devBossWaves(r1, "all", 3)).toThrow(/ruleset r1 has no bosses/);
  });
});

describe("devPowers", () => {
  it("a list: power:count, count 1 when left out", () => {
    expect(devPowers(r3, "frost-pulse:2,comet-burst:1,colony-shield")).toEqual({ "frost-pulse": 2, "comet-burst": 1, "colony-shield": 1 });
  });

  it("all: every power at the cap (2 each)", () => {
    expect(devPowers(r3, "all")).toEqual({ "colony-shield": 2, "comet-burst": 2, "frost-pulse": 2 });
  });

  it("more than the cap gives the cap: the charges go through game-core's grant, the one place the cap lives", () => {
    expect(devPowers(r3, "frost-pulse:5")).toEqual({ "frost-pulse": 2 });
  });

  it("refuses an unknown power, a bad count, and a ruleset with no powers (r1, the live game)", () => {
    expect(() => devPowers(r3, "laser:1")).toThrow(/no power "laser"/);
    expect(() => devPowers(r3, "frost-pulse:0")).toThrow(/must be 1 to 9/);
    const r1 = parseRuleset(rulesetFile("r1"));
    expect(() => devPowers(r1, "all")).toThrow(/r1 has no meteor powers/);
    expect(() => devPowers(r1, "frost-pulse:1")).toThrow(/r1 has no power "frost-pulse"/);
  });
});

describe("Phase 34 performance scenarios (C14)", () => {
  const simFile = join(import.meta.dirname, "..", "..", "..", "..", "tools", "sim", "game_data.json");
  const sim = JSON.parse(readFileSync(simFile, "utf8")) as { waves: { wave: number; groups: never[]; hpMult: number; speedMult: number }[] };

  it("?simWave= copies the simulator's wave, renumbered", () => {
    const [wave] = simWaves(sim.waves, "37", 3);
    const original = sim.waves.find((w) => w.wave === 37);
    expect(wave).toEqual({ wave: 3, groups: original?.groups, hpMult: original?.hpMult, speedMult: original?.speedMult });
    expect(() => simWaves(sim.waves, "99", 3)).toThrow("no wave");
  });

  it("?stress=1: 60 aliens against 16 level-3 astronauts within every deploy cap", () => {
    expect(stressWave(9).groups.reduce((n, g) => n + g.count, 0)).toBe(60);
    const pads = Array.from({ length: 16 }, (_, i) => `p${String(i + 1).padStart(2, "0")}`);
    const placements = stressPlacements(r3, pads);
    expect(placements).toHaveLength(16);
    expect(placements.every((p) => p.level === 3)).toBe(true);
    const counts: Record<string, number> = {};
    for (const p of placements) counts[p.classId] = (counts[p.classId] ?? 0) + 1;
    for (const [id, n] of Object.entries(counts)) expect(n).toBeLessThanOrEqual(r3.classes[id]?.deployCap ?? 16);
  });
});

describe("?boss=made (Stage AB, AB3)", () => {
  it("adds a copy of the Great Glorp under an ID with no art, drawn as a made boss, and plays it in a dev wave", () => {
    const r4 = parseRuleset(rulesetFile("r4"));
    const ruleset = withDevMadeBoss(r4);
    const boss = ruleset.bosses[DEV_MADE_BOSS]!;
    expect(boss.name).toBe("Made Boss");
    expect(boss.phases).toEqual(r4.bosses["boss5"]!.phases);
    expect(r4.bosses[DEV_MADE_BOSS]).toBeUndefined(); // a copy: the loaded ruleset is untouched
    expect(bossArt(DEV_MADE_BOSS, { boss })?.phases.map((p) => p.move.id)).toEqual([1, 2, 3, 4].map((n) => `boss-${DEV_MADE_BOSS}-p${n}-walk`));
    expect(devBossWaves(ruleset, DEV_MADE_BOSS, 7)[0]!.groups[1]).toEqual({ type: DEV_MADE_BOSS, count: 1, at: 3, gap: 0 });
  });

  it("is refused for a ruleset with no boss to copy", () => {
    expect(() => withDevMadeBoss(parseRuleset(rulesetFile("r1")))).toThrow(/no boss to copy/u);
  });

  it("?astronaut=made adds Gizmo, a copy of Juno with no art of its own, placeable from wave 1 (Stage AS, AS2)", () => {
    const r4 = parseRuleset(rulesetFile("r4"));
    const ruleset = withDevMadeAstronaut(r4);
    const gizmo = ruleset.classes[DEV_MADE_ASTRONAUT]!;
    expect([gizmo.name, gizmo.attack, gizmo.unlockAfterWave]).toEqual(["Gizmo", "blast", 0]);
    expect(gizmo.levels).toEqual(r4.classes["juno"]!.levels);
    expect(r4.classes[DEV_MADE_ASTRONAUT]).toBeUndefined(); // a copy: the loaded ruleset is untouched
    expect(astronautArt(DEV_MADE_ASTRONAUT, 3).attack.id).toBe(`astronaut-${DEV_MADE_ASTRONAUT}-l3-action`);
  });
});
