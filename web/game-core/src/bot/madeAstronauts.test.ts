// Made astronauts and the test players (Stage AS, AS2; ADR-0059 decision 4): a made astronaut plays like its twin,
// the built-in class with its attack shape, and the competent player buys it where its plan has the twin, so a level's
// balance checks include it. With only the six, the plan is the six's (the bot and balance tests stay as they were).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GAME_DATA_DIR } from "../../scripts/build-bounds";
import { parsePlanet, parseRuleset } from "../data/game-data";
import { twinOf } from "../data/twins";
import { compileBattleConfig } from "../sim/config";
import type { Battle } from "../sim/battle";
import { competentPolicy, configTwin, playWaveSet, type Policy } from ".";

type Raw = Record<string, unknown> & { classes: Record<string, Record<string, unknown>> };
const read = (dir: string, name: string): Raw => JSON.parse(readFileSync(join(GAME_DATA_DIR, dir, name), "utf8")) as Raw;

/** r4 with three made astronauts, each a renamed copy of a built-in class, and the campaign offering them. */
function withMade(): { ruleset: ReturnType<typeof parseRuleset>; config: ReturnType<typeof compileBattleConfig> } {
  const raw = read("ruleset", "r4.json");
  const copy = (from: string, name: string) => ({ ...raw.classes[from], name, role: "Made for a test" });
  raw.classes = { ...raw.classes, comet: copy("nova", "Comet"), frosty: copy("pip", "Frosty"), bubble: copy("mira", "Bubble") };
  const ruleset = parseRuleset(raw);
  const planetRaw = read("campaign", "luna-1-c2.json") as Raw & { waveSets: Record<string, { classes: string[] }> };
  planetRaw.waveSets["campaign"]!.classes = [...planetRaw.waveSets["campaign"]!.classes, "comet", "frosty", "bubble"];
  return { ruleset, config: compileBattleConfig(ruleset, parsePlanet(planetRaw, ruleset), "campaign") };
}

/** The competent player, noting every class on the board after each preparation. */
function watched(inner: Policy, seen: Set<string>): Policy {
  return {
    ...inner,
    prep(b: Battle): void {
      inner.prep(b);
      for (const t of b.towers) seen.add(t.classId);
    },
    tick: (b) => inner.tick(b),
    afterWave: (o) => inner.afterWave(o),
  };
}

describe("a made astronaut's twin", () => {
  it("follows from its attack shape, and a long range makes a one-alien astronaut an Orion", () => {
    expect(twinOf("nova", "single", 2.5)).toBe("nova");
    expect(twinOf("orion", "single", 4.5)).toBe("orion");
    expect(twinOf("zap", "single", 2.5)).toBe("nova");
    expect(twinOf("zap", "single", 4)).toBe("orion");
    expect(twinOf("zap", "slow", 2.5)).toBe("pip");
    expect(twinOf("zap", "blast", 2.5)).toBe("juno");
    expect(twinOf("zap", "shield", null)).toBe("mira");
    expect(twinOf("zap", "buff", null)).toBe("sol");
  });

  it("is read from a battle's classes", () => {
    const { config } = withMade();
    expect([configTwin(config, "comet"), configTwin(config, "frosty"), configTwin(config, "bubble"), configTwin(config, "nobody")]).toEqual(["nova", "pip", "mira", null]);
  });
});

describe("the competent player with made astronauts", () => {
  it("buys each made astronaut where its plan has the twin, beside the six", { tags: ["slow"], timeout: 120_000 }, () => {
    const { ruleset, config } = withMade();
    const seen = new Set<string>();
    const r = playWaveSet(ruleset, config, watched(competentPolicy(config), seen), { learn: 0.6, meteors: false, maxWave: 40 });
    expect(r.cleared).toBe(40);
    for (const id of ["comet", "frosty", "nova", "pip"]) expect(seen.has(id)).toBe(true);
    // The colony shield is held by the made shield astronaut instead of Mira (one holder, as Mira's rule; from wave 36).
    expect(seen.has("bubble")).toBe(true);
    expect(seen.has("mira")).toBe(false);
  });
});
