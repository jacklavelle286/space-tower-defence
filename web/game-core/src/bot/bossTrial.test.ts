// The boss trial (Stage AB, AB4; ADR-0057 decision 5, C17.4). Tried in the campaign's wave-10 boss wave, where only
// Pip can be missing, so the runs stay short: a made boss as strong as King Wobble passes, one made as tough as the
// boss maker allows is refused, and a boss is tried in the boss wave nearest the one it is meant for.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GAME_DATA_DIR } from "../../scripts/build-bounds";
import { parsePlanet, parseRuleset, type Boss, type Ruleset } from "../data/game-data";
import { bossTrial, FULL_MARGIN, WITHOUT_MARGIN } from ".";

const r4 = parseRuleset(JSON.parse(readFileSync(join(GAME_DATA_DIR, "ruleset", "r4.json"), "utf8")));
const luna = parsePlanet(JSON.parse(readFileSync(join(GAME_DATA_DIR, "campaign", "luna-1-c2.json"), "utf8")), r4);
const withBoss = (id: string, boss: Boss): Ruleset => ({ ...r4, bosses: { ...r4.bosses, [id]: boss } });

describe("bossTrial", () => {
  it("passes a made boss as strong as King Wobble in the wave-10 boss wave, with Pip removed too", () => {
    const heard: (string | null)[] = [];
    const result = bossTrial(withBoss("grumble", { ...r4.bosses["boss1"]!, name: "Grumble" }), luna, "grumble", {
      wave: 10,
      onVariant: (v) => heard.push(v.without),
    });
    expect([result.wave, result.replaced]).toEqual([10, "boss1"]);
    expect(result.variants.map((v) => [v.without, v.needed])).toEqual([
      [null, FULL_MARGIN],
      ["pip", WITHOUT_MARGIN], // Nova is the starting class, and Juno onwards unlock after wave 10
    ]);
    expect(heard).toEqual([null, "pip"]);
    expect(result.variants.every((v) => v.margin !== null && v.margin >= v.needed)).toBe(true);
    expect(result.ok).toBe(true);
  }, 60_000);

  it("refuses a boss as tough as the boss maker allows in the wave-10 boss wave", () => {
    const tough: Boss = {
      name: "Tough",
      hp: 4000,
      speed: 0.6,
      leak: 20,
      bounty: 30,
      slowFactorPct: 50,
      phases: [
        { fromPct: 100, name: "Plated", speedFactor: 1.0, armour: 5, onEnter: { selfBubbles: 10 } },
        { fromPct: 10, name: "Rush", speedFactor: 1.4, armour: 5 },
      ],
    };
    const result = bossTrial(withBoss("tough", tough), luna, "tough", { wave: 10 });
    expect(result.ok).toBe(false);
    expect(result.variants[0]!.margin ?? 0).toBeLessThan(FULL_MARGIN);
  }, 60_000);

  it("is tried in the boss wave nearest the one it is meant for; an unknown boss is an error", () => {
    expect(() => bossTrial(r4, luna, "nobody")).toThrow(/no boss "nobody"/u);
    const noBosses = { ...luna, waveSets: { ...luna.waveSets, campaign: { ...luna.waveSets["campaign"]!, waves: [1, 2, 3] } } };
    expect(() => bossTrial(r4, noBosses, "boss1")).toThrow(/has no boss wave/u);
  });
});
