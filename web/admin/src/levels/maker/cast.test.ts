// Who is in a made level (AB5): the five stay the default whatever the owner has made; "mine" picks a published made
// boss only for the boss wave it was tried in; the backdrop; Make it all again keeps the open level's choices.
import { parseRuleset, type Ruleset } from "@scd/game-core";
import { describe, expect, it } from "vitest";
import { newBossFields, rulesetBoss } from "../bosses/bossForm";
import { REPO_RULESET, currentRulesetRaw } from "../levelFile";
import {
  astronautChoiceFromLevel,
  astronautsFor,
  AUTO,
  AUTO_CHOICE,
  backdropFor,
  bossesFor,
  bossNotes,
  BUILT_IN,
  BUILT_IN_CHOICE,
  builtInBosses,
  choiceFromLevel,
  madeAliens,
  madeAstronauts,
  madeAstronautsFor,
  type Cast,
} from "./cast";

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
    // A built-in boss moved to another wave (owner 2026-12-07) stays there: it reads by its ID, not as that wave's usual.
    const moved = [{ wave: 10, groups: [{ type: "boss3" }] }];
    const choice = choiceFromLevel(ruleset, { waves: moved, map: { art: { backdrop: null } } });
    expect(choice.bosses).toEqual({ 10: "boss3" });
    expect(bossesFor(ruleset, CAST, choice, 7)[0]).toBe("boss3");
  });
});

describe("astronauts (AS4)", () => {
  /** The live ruleset after the owner published Gizmo (a copy of Juno), Ozzy (a blast like Juno, but an O, as Orion)
   *  and Jet (a one-alien astronaut with a short reach, so it plays like Nova). */
  function withAstronauts(): Ruleset {
    const raw = currentRulesetRaw() as { classes: Record<string, Record<string, unknown>> };
    const copy = (from: string, name: string) => ({ ...raw.classes[from], name, role: "Made for a test" });
    return parseRuleset({ ...raw, classes: { ...raw.classes, gizmo: copy("juno", "Gizmo"), ozzy: copy("juno", "Ozzy"), jet: copy("nova", "Jet") } });
  }
  const ruleset = withAstronauts();
  const SIX = ["nova", "pip", "juno", "orion", "mira", "sol"];

  it("knows my astronauts and the one each plays like", () => {
    expect(madeAstronauts(ruleset)).toEqual(["gizmo", "jet", "ozzy"]);
    expect(madeAstronauts(REPO_RULESET)).toEqual([]);
    expect(madeAstronautsFor(ruleset, "juno")).toEqual(["gizmo", "ozzy"]);
    expect(madeAstronautsFor(ruleset, "pip")).toEqual([]);
  });

  it("left to the maker, one of mine like Juno takes Juno's place, never one whose letter is taken", () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { classes, notes } = astronautsFor(ruleset, SIX, AUTO_CHOICE, seed);
      // Ozzy starts with O, as Orion does, so when the number picks Ozzy, Juno stays.
      if (classes.includes("gizmo")) {
        expect(classes).toEqual(["nova", "pip", "gizmo", "orion", "mira", "sol"]);
        expect(notes).toEqual(["Your astronauts: Gizmo (in place of Juno)."]);
      } else {
        expect(classes).toEqual(SIX);
        expect(notes).toEqual(["Ozzy starts with the same letter as Orion, so Juno stays."]);
      }
      expect(astronautsFor(ruleset, SIX, AUTO_CHOICE, seed)).toEqual({ classes, notes });
    }
    expect(new Set([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => astronautsFor(ruleset, SIX, AUTO_CHOICE, seed).classes[2]))).toEqual(new Set(["gizmo", "juno"]));
    expect(astronautsFor(REPO_RULESET, SIX, AUTO_CHOICE, 3)).toEqual({ classes: SIX, notes: [] });
  });

  it("keeps the six when asked, takes a chosen one anywhere, and never the same one twice", () => {
    expect(astronautsFor(ruleset, SIX, BUILT_IN_CHOICE, 3).classes).toEqual(SIX);
    const chosen = astronautsFor(ruleset, SIX, { bosses: {}, astronauts: { juno: "jet", pip: "gizmo", sol: "gizmo" }, backdrop: AUTO }, 3);
    expect(chosen.classes).toEqual(["nova", "gizmo", "jet", "orion", "mira", "sol"]);
    expect(chosen.notes).toEqual(["Your astronauts: Gizmo (in place of Pip), Jet (in place of Juno).", "Gizmo is already in, so Sol stays."]);
    // In Sol's place Jet would meet Juno: the same first letter.
    expect(astronautsFor(ruleset, SIX, { bosses: {}, astronauts: { sol: "jet", juno: BUILT_IN }, backdrop: AUTO }, 3)).toEqual({ classes: SIX, notes: ["Jet starts with the same letter as Juno, so Sol stays."] });
    expect(astronautsFor(ruleset, SIX, { bosses: {}, astronauts: { juno: "gone" }, backdrop: AUTO }, 3).classes).toEqual(SIX); // no longer live
  });

  it("Make it all again keeps the open level's astronauts", () => {
    const level = (classes: string[]) => ({ map: { art: { backdrop: null } }, waveSets: { campaign: { classes } } });
    expect(choiceFromLevel(ruleset, level(["nova", "gizmo", "jet", "orion", "mira", "sol"])).astronauts).toEqual({
      pip: "jet",
      juno: "gizmo",
      orion: BUILT_IN,
      mira: BUILT_IN,
      sol: BUILT_IN,
    });
    expect(astronautChoiceFromLevel(ruleset, SIX)).toEqual({ pip: BUILT_IN, juno: BUILT_IN, orion: BUILT_IN, mira: BUILT_IN, sol: BUILT_IN });
  });
});
