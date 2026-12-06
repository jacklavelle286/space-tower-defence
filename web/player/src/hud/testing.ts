// Test helpers for the battlefield controls (excluded from the app build by tsconfig.json): an r3 battle on the first-contact planet with every class listed.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compileBattleConfig, initialRunState, parsePlanet, parseRuleset, type BattleConfig } from "@scd/game-core";
import { GameBridge } from "../game/GameBridge";
import { LocalRun } from "../game/localRun";

const GAME_DATA = join(import.meta.dirname, "..", "..", "..", "..", "game-data");
const readJson = (path: string): unknown => JSON.parse(readFileSync(join(GAME_DATA, path), "utf8"));

/** Ruleset r3, with Gizmo (a made astronaut: a copy of Juno with no art of its own, Stage AS) when `made`. */
function r3(made: boolean) {
  const raw = structuredClone(readJson("ruleset/r3.json")) as { classes: Record<string, Record<string, unknown>> };
  if (made) raw.classes["gizmo"] = { ...raw.classes["juno"], name: "Gizmo", role: "Test Astronaut" };
  return parseRuleset(raw);
}

/** Ruleset r3 with every class in the wave set (a CHALLENGE, so none is locked) and every pad open; with `made`, Gizmo
 *  too. */
export function everyClassConfig(made = false): BattleConfig {
  const ruleset = r3(made);
  const raw = structuredClone(readJson("campaign/luna-1-c1.json")) as { waveSets: Record<string, { classes: string[]; padsOpenAsForWave: number }> };
  const set = raw.waveSets["first-contact"];
  if (set !== undefined) {
    set.classes = ["nova", "pip", "juno", "orion", "mira", "sol", ...(made ? ["gizmo"] : [])];
    set.padsOpenAsForWave = 26;
  }
  return compileBattleConfig(ruleset, parsePlanet(raw, ruleset), "first-contact");
}

export function bridgeWith(credits: number, powers: Record<string, number> = {}, made = false): GameBridge {
  const config = everyClassConfig(made);
  const start = initialRunState(r3(made), config, ["continue"]);
  if (start.snapshot === undefined) throw new Error("a new run has a snapshot");
  let n = 0;
  const run = new LocalRun(
    { ...start, snapshot: { ...start.snapshot, credits, powers } },
    () => `00000000-0000-4000-8000-${String((n += 1)).padStart(12, "0")}`,
  );
  return new GameBridge(config, run, "test-seed", { announceNewAliens: false }); // the new-alien card (Phase 66) has its own tests
}
