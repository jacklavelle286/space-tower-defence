// Who is in a made level (AB5): the five stay the default whatever the owner has made; "mine" picks a published made
// boss only for the boss wave it was tried in; the backdrop; Make it all again keeps the open level's choices.
import { parseRuleset, type Ruleset } from "@scd/game-core";
import { describe, expect, it } from "vitest";
import { newBossFields, rulesetBoss } from "../bosses/bossForm";
import { REPO_RULESET, currentRulesetRaw } from "../levelFile";
import { AUTO, AUTO_CHOICE, backdropFor, bossesFor, bossNotes, BUILT_IN, BUILT_IN_CHOICE, builtInBosses, choiceFromLevel, madeAliens, type Cast } from "./cast";

const FIVE = ["boss1", "boss2", "boss3", "boss4", "boss5"];

/** The live ruleset after the owner published Grumble (weaker than King Wobble, for wave 30), Gloop (for wave 30) and
 *  an alien, Zorp. */
function withMade(): Ruleset {
  const raw = currentRulesetRaw() as { aliens: Record<string, unknown>; bosses: Record<string, unknown> };
  const grumble = rulesetBoss({ ...newBossFields("Grumble"), hp: 300 });
  const gloop = rulesetBoss({ ...newBossFields("Gloop"), hp: 1800 });
  return parseRuleset({ ...raw, aliens: { ...raw.aliens, zorp: { ...(raw.aliens["blob"] as object), name: "Zorp" } }, bosses: { ...raw.bosses, grumble, gloop } });
}

const CAST: Cast = {
  madeBosses: [
    { bossId: "grumble", name: "Grumble", wave: 30 },
    { bossId: "gloop", name: "Gloop", wave: 30 },
    { bossId: "ghost", name: "Not in this ruleset", wave: 10 },
  ],
  backgrounds: [
    { id: "pic-a", name: "Red hills" },
    { id: "pic-b", name: "Ice field" },
  ],
};

describe("cast", () => {
  const ruleset = withMade();

  it("the built-in bosses are the five, weakest first, even with a weaker made boss in the ruleset", () => {
    expect(builtInBosses(ruleset)).toEqual(FIVE);
    expect(builtInBosses(REPO_RULESET)).toEqual(FIVE);
    expect(madeAliens(ruleset)).toEqual(["zorp"]);
    expect(madeAliens(REPO_RULESET)).toEqual([]);
  });

  it("picks one of mine for the wave it was made for, the five elsewhere, and the same for the same number", () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const bosses = bossesFor(ruleset, CAST, AUTO_CHOICE, seed);
      expect([bosses[0], bosses[1], bosses[3], bosses[4]]).toEqual(["boss1", "boss2", "boss4", "boss5"]); // "ghost" is not live
      expect(["grumble", "gloop"]).toContain(bosses[2]);
      expect(bossesFor(ruleset, CAST, AUTO_CHOICE, seed)).toEqual(bosses);
    }
    const picks = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => bossesFor(ruleset, CAST, AUTO_CHOICE, seed)[2]));
    expect(picks).toEqual(new Set(["grumble", "gloop"]));
    expect(bossNotes(ruleset, ["boss1", "grumble"])).toBe("King Wobble, Grumble (yours)");
  });

  it("keeps the five when asked, and takes a chosen boss", () => {
    expect(bossesFor(ruleset, CAST, BUILT_IN_CHOICE, 7)).toEqual(FIVE);
    expect(bossesFor(ruleset, CAST, { bosses: { 30: "gloop", 50: BUILT_IN }, backdrop: AUTO }, 7)).toEqual(["boss1", "boss2", "gloop", "boss4", "boss5"]);
    expect(bossesFor(ruleset, CAST, { bosses: { 30: "gone" }, backdrop: AUTO }, 7)[2]).toBe("boss3"); // no longer live
    expect(bossesFor(ruleset, { madeBosses: [], backgrounds: [] }, AUTO_CHOICE, 7)).toEqual(FIVE);
  });

  it("the backdrop: one of mine by the number, Moonbeam ground, or the one chosen", () => {
    expect(["pic-a", "pic-b"]).toContain(backdropFor(CAST, AUTO_CHOICE, 3));
    expect(backdropFor(CAST, AUTO_CHOICE, 3)).toBe(backdropFor(CAST, AUTO_CHOICE, 3));
    expect(backdropFor({ ...CAST, backgrounds: [] }, AUTO_CHOICE, 3)).toBeNull();
    expect(backdropFor(CAST, BUILT_IN_CHOICE, 3)).toBeNull();
    expect(backdropFor(CAST, { bosses: {}, backdrop: "pic-b" }, 3)).toBe("pic-b");
  });

  it("Make it all again starts from the open level's bosses and backdrop", () => {
    const waves = [10, 20, 30].map((wave) => ({ wave, groups: [{ type: "blob" }, { type: wave === 30 ? "grumble" : `boss${wave / 10}` }] }));
    expect(choiceFromLevel(ruleset, { waves, map: { art: { backdrop: "pic-a" } } })).toEqual({ bosses: { 10: BUILT_IN, 20: BUILT_IN, 30: "grumble" }, backdrop: "pic-a" });
    expect(choiceFromLevel(ruleset, { map: { art: { backdrop: null } } })).toEqual({ bosses: {}, backdrop: BUILT_IN });
  });
});
