// The astronaut maker's model (Stage AS, AS3; ADR-0059): the same bounds and the same cases as api/shared/astronauts.py
// (contracts/fixtures/astronaut-maker/cases.json), and the words the page shows.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { AstronautFields } from "../../api";
import { astronautProblems, describeLevel, makerBounds, problemText, twinOfFields, value, valueWords } from "./astronautForm";

const repo = (path: string): unknown => JSON.parse(readFileSync(resolve(__dirname, "../../../../../", path), "utf8"));
type Raw = { classes: Record<string, { attack: string; unlockAfterWave: number; deployCap: number | null; levels: Record<string, number>[] }> };
const R4 = repo("game-data/ruleset/r4.json") as Raw;
const CASES = repo("contracts/fixtures/astronaut-maker/cases.json") as { ruleset: string; cases: { name: string; body: Record<string, unknown>; problems: unknown[] }[] };
const BOUNDS = makerBounds(R4.classes);

describe("astronautProblems", () => {
  it.each(CASES.cases.map((c) => [c.name, c] as const))("%s", (_name, c) => {
    expect(CASES.ruleset).toBe("r4");
    expect(astronautProblems(c.body, BOUNDS)).toEqual(c.problems);
  });
});

describe("makerBounds", () => {
  it("reads the bounds from r4's six", () => {
    expect(Object.keys(BOUNDS.shapes)).toEqual(["single", "slow", "blast", "shield", "buff"]);
    expect(BOUNDS.cost).toEqual([[50, 170], [60, 200], [150, 330]]);
    expect(BOUNDS.shapes.single?.deployCap).toEqual({ max: 3, none: true });
    expect(BOUNDS.shapes.buff?.unlock).toEqual([25, 25]);
    expect(BOUNDS.shapes.single?.value[0]).toBeCloseTo(0.5515, 4);
    expect(BOUNDS.shapes.shield?.repair[0]).toBe(0);
  });

  it("offers no shape the ruleset's six do not have", () => {
    const novaOnly = makerBounds({ nova: R4.classes["nova"]!, gizmo: { ...R4.classes["juno"]! } });
    expect(Object.keys(novaOnly.shapes)).toEqual(["single"]);
  });
});

const JUNO: AstronautFields = {
  name: "Gizmo",
  role: "Fizz Engineer",
  attack: "blast",
  unlockAfterWave: 10,
  deployCap: 4,
  levels: R4.classes["juno"]!.levels.map(({ level: _l, ...rest }) => rest as AstronautFields["levels"][number]),
};

describe("words", () => {
  it("says each level, its value and its twin", () => {
    expect(describeLevel(JUNO, 0)).toBe("Level 1 (110 credits): throws a blast 1 tiles wide for 16 every 1.8 s, reaching 2.5 tiles.");
    expect(valueWords(JUNO, BOUNDS, 2)).toMatch(/^Value for its price: \d+% of the best of the six at level 3\.$/u);
    expect(twinOfFields(JUNO)).toBe("juno");
    expect(twinOfFields({ ...JUNO, attack: "single", levels: [{ cost: 120, range: 4.5, period: 2, damage: 40 }] })).toBe("orion");
  });

  it("says a problem in words", () => {
    const greedy = { ...JUNO, levels: [JUNO.levels[0]!, JUNO.levels[1]!, { ...JUNO.levels[2]!, damage: 30 }] };
    const problems = astronautProblems(greedy, BOUNDS);
    expect(problems).toEqual([{ field: "levels[2]", rule: "too_good" }]);
    expect(problemText(problems[0]!, greedy, BOUNDS)).toMatch(/^Level 3 is too good for its price: 1\d\d% of the best/u);
    expect(value("blast", greedy.levels, 2)).toBeGreaterThan(BOUNDS.shapes.blast!.value[2]!);
    expect(problemText({ field: "name", rule: "initial" }, JUNO, BOUNDS)).toMatch(/not U, X, T, F, R/u);
    expect(problemText({ field: "levels[1].splashRadius", rule: "range" }, JUNO, BOUNDS)).toBe("Level 2: Blast size (tiles) is 1 to 1.4.");
    expect(problemText({ field: "levels[0].repairOnWaveClear", rule: "range" }, { ...JUNO, attack: "shield" }, BOUNDS)).toBe("Level 1: Repairs after a wave is 0 to 0.");
  });
});
