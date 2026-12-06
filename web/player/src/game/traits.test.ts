// The alien trait icons (Phase 65d, D10.5).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { compileBattleConfig, parsePlanet, parseRuleset, type AlienStats } from "@scd/game-core";
import { describe, expect, it } from "vitest";
import { alienTraits, TRAIT_ICON, TRAIT_ICON_PX, traitIconOffsets } from "./traits";

const REPO = join(import.meta.dirname, "..", "..", "..", "..");
const readJson = (path: string): unknown => JSON.parse(readFileSync(join(REPO, "game-data", path), "utf8"));
const ruleset = parseRuleset(readJson("ruleset/r4.json"));
const config = compileBattleConfig(ruleset, parsePlanet(readJson("campaign/luna-1-c2.json"), ruleset), "campaign");
const alien = (type: string): AlienStats => {
  const a = config.aliens[type];
  if (a === undefined) throw new Error(type);
  return a;
};
const catalogue = JSON.parse(readFileSync(join(REPO, "docs", "art", "asset-catalogue.json"), "utf8")) as {
  assets: { id: string; appPath: string; anchor: number[]; displaySize: number[] }[];
};

describe("alien traits", () => {
  it.each([
    ["blob", []],
    ["swarm", []], // a cluster has no icon (D10.5)
    ["shell", ["armour"]],
    ["flutter", ["flying"]],
    ["guard", ["bubbles"]],
    ["patch", ["healer"]],
    ["slime", ["splitter"]],
    ["craft", ["carrier"]],
  ])("%s", (type, traits) => {
    expect(alienTraits(alien(type), config.aliens)).toEqual(traits);
  });

  it("a boss shows none; a made alien with several abilities shows each", () => {
    for (const id of Object.keys(ruleset.bosses)) expect(alienTraits(alien(id), config.aliens)).toEqual([]);
    const made: AlienStats = { ...alien("blob"), armour: 2, healer: alien("patch").healer, flying: true };
    expect(alienTraits(made, config.aliens)).toEqual(["flying", "armour", "healer"]);
  });

  it.each(Object.values(TRAIT_ICON).map((a) => [a.id, a]))("%s matches its catalogue entry and its file exists", (id, asset) => {
    const entry = catalogue.assets.find((a) => a.id === id);
    expect(entry).toBeDefined();
    expect(`/${entry?.appPath.replace(/^web\/player\/public\//, "")}`).toBe(asset.path);
    expect([entry?.anchor, entry?.displaySize]).toEqual([asset.anchor, asset.displaySize]);
    expect(existsSync(join(REPO, "web", "player", "public", asset.path))).toBe(true);
  });

  it("icons sit side by side, centred, above the alien", () => {
    expect(traitIconOffsets(1, 128)).toEqual([[0, -(128 + TRAIT_ICON_PX / 2 - 4)]]);
    const two = traitIconOffsets(2, 64);
    expect(two[0]?.[0]).toBe(-(two[1]?.[0] ?? 0));
  });
});
