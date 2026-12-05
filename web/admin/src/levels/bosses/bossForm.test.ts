// The boss maker's model (AB4): every built-in boss fits inside LIMITS.bossMaker, the rules in words, the fields as the
// API takes them, and the ruleset entry the trial plays parses with game-core.
import { parseRuleset } from "@scd/game-core";
import { describe, expect, it } from "vitest";
import type { BossFields } from "../../api";
import { currentRulesetRaw, REPO_RULESET } from "../levelFile";
import { bossProblems, cleanFields, describePhase, marginWords, newBossFields, nextPhase, releasedTotal, rulesetBoss } from "./bossForm";

const ALIENS = Object.keys(REPO_RULESET.aliens);
const nameOf = (id: string) => REPO_RULESET.aliens[id]?.name ?? id;

describe("bossForm", () => {
  it("a new boss and every built-in boss fit inside the boss maker's limits", () => {
    expect(bossProblems(newBossFields("Grumble"), ALIENS)).toEqual([]);
    Object.values(REPO_RULESET.bosses).forEach((b, i) => {
      const fields: BossFields = { name: b.name, wave: (i + 1) * 10, hp: b.hp, speed: b.speed, leak: b.leak, bounty: b.bounty, phases: b.phases as BossFields["phases"], onDefeatRelease: b.onDefeatRelease ?? [] };
      expect(bossProblems(fields, ALIENS), b.name).toEqual([]);
    });
  });

  it("says what is wrong in words", () => {
    const base = newBossFields("Grumble");
    const [first, second] = base.phases;
    expect(bossProblems({ ...base, phases: [first!, { ...second!, fromPct: 100 }] }, ALIENS)).toEqual(["Phase 2 starts at 10% to 90% health."]);
    expect(bossProblems({ ...base, phases: [first!, { ...second!, fromPct: 60 }, { ...second!, fromPct: 70 }] }, ALIENS)).toEqual(["Phase 3 must start lower than phase 2 (60%)."]);
    expect(bossProblems({ ...base, phases: [{ ...first!, onEnter: { release: [{ type: "blob", count: 1 }] } }, second!] }, ALIENS)).toEqual([
      "Phase 1 is the boss arriving: it can only start with bubbles.",
    ]);
    const many = { ...base, phases: [first!, { ...second!, onEnter: { release: [{ type: "blob", count: 8 }] } }], onDefeatRelease: [{ type: "mite", count: 7 }] };
    expect(releasedTotal(many)).toBe(15);
    expect(bossProblems(many, ALIENS)).toEqual(["It releases at most 14 aliens in all (now 15)."]);
    expect(bossProblems({ ...base, hp: 4010, wave: 25 }, ALIENS)).toEqual(["Health is 300 to 4000, in steps of 50.", "Pick the boss wave it is for."]);
  });

  it("adds a phase lower down, and sends no empty actions", () => {
    expect(nextPhase({ fromPct: 50, name: "Dash", speedFactor: 1.2, armour: 0 })).toEqual({ fromPct: 30, name: "Phase 30", speedFactor: 1.2, armour: 0 });
    const fields = { ...newBossFields(" Grumble "), phases: [{ fromPct: 100, name: "A", speedFactor: 1, armour: 0, onEnter: {} }, { fromPct: 50, name: "B", speedFactor: 1, armour: 0, onEnter: { release: [] } }] };
    const clean = cleanFields(fields);
    expect(clean.name).toBe("Grumble");
    expect(clean.phases.map((p) => p.onEnter)).toEqual([undefined, undefined]);
  });

  it("the ruleset entry parses with game-core, and each phase is said in words", () => {
    const fields: BossFields = {
      ...newBossFields("Grumble"),
      phases: [
        { fromPct: 100, name: "Stomp", speedFactor: 1, armour: 2, onEnter: { selfBubbles: 3 } },
        { fromPct: 50, name: "Dash", speedFactor: 1.3, armour: 0, onEnter: { giveBubbles: { layers: 1, radius: 2 }, release: [{ type: "mite", count: 4 }] } },
      ],
      onDefeatRelease: [{ type: "blob", count: 2 }],
    };
    const raw = currentRulesetRaw() as { bosses: Record<string, unknown> };
    const ruleset = parseRuleset({ ...raw, bosses: { ...raw.bosses, grumble: rulesetBoss(fields) } });
    expect(ruleset.bosses["grumble"]?.phases).toHaveLength(2);
    expect(fields.phases.map((p, i) => describePhase(p, i, nameOf))).toEqual([
      "Phase 1, Stomp: arrives, walks at its own speed, armour 2, hides in 3 bubbles.",
      `Phase 2, Dash: at 50% health, walks ×1.3 faster, gives a bubble to aliens within 2 tiles, releases 4 ${nameOf("mite")}.`,
    ]);
    expect([marginWords(1.4, 1.1), marginWords(0.91, 0.9), marginWords(null, 1.1)]).toEqual([
      "room +40% (needs +10% or more)",
      "room −9% (needs −10% or more)",
      "the test player lost before reaching this wave",
    ]);
  });
});
