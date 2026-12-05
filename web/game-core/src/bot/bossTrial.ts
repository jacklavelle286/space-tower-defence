// The boss trial (Stage AB, AB4; ADR-0057 decision 5, C17.4): before a made boss is published, the competent test
// player, with no learning success and no meteor powers, plays a standard test wave with it, with every class and
// again with each single class removed. The standard test wave is the campaign's boss wave nearest TRIAL_WAVE: its
// escorts stay and its boss is replaced by the made one, so the boss meets the board a child has at that point. A made
// boss says which boss wave it is meant for (10 to 50; decided while building AB4, 2026-12-05: at a fixed wave 30 the
// Mothership and the Great Glorp themselves fail, so a boss meant for wave 50 is tried in wave 50).
//
// The measure is the wave's margin (C8.1, measureWaves): how much tougher every health value could be before anything
// leaks, on the board as built before the wave (no buying during it). The bar is "at least as fair as the five"
// (decided while building AB4, 2026-12-05): the five bosses, each in its own wave, measure 1.13 (Captain Clank) to
// 2.08 with every class, and 0.91 at worst with one class removed (the Mothership without Orion; in the full campaign,
// where the player also buys during waves, C17.4 has every boss beaten without Orion). So a made boss needs FULL_MARGIN
// with every class and WITHOUT_MARGIN with any one removed, and every built-in boss passes. The starting class (Nova)
// is never removed, as in C17.4's table, and nor is a class that unlocks after the test wave.
//
// Pure and deterministic (the competent player is not random), so the admin's Check and the publisher agree.
import type { PlanetDocument, Ruleset } from "../data/game-data";
import { compileBattleConfig } from "../sim/config";
import { deriveBlueprint } from "./board";
import { measureWaves } from "./margin";
import { competentPolicy } from "./policies";

/** The boss waves a made boss may be meant for (C7: a boss every tenth wave), and the default (the third boss). */
export const BOSS_WAVES: readonly number[] = [10, 20, 30, 40, 50];
export const TRIAL_WAVE = 30;
/** The margin needed with every class (ADR-0057 decision 5; the five bosses measure 1.13 to 2.08). */
export const FULL_MARGIN = 1.1;
/** The margin needed with one class removed (the five bosses measure 0.91 at worst). */
export const WITHOUT_MARGIN = 0.9;

export interface BossTrialVariant {
  /** The class removed, or null for every class. */
  readonly without: string | null;
  /** The test wave's margin, or null when the test player lost before reaching it. */
  readonly margin: number | null;
  readonly needed: number;
  readonly ok: boolean;
}

export interface BossTrialResult {
  readonly ok: boolean;
  readonly bossId: string;
  /** The wave set position played (1-based) and the boss it replaced there. */
  readonly wave: number;
  readonly replaced: string;
  readonly variants: readonly BossTrialVariant[];
}

/** The campaign wave set's boss wave nearest `near`: its position and the authored wave. */
function testWave(ruleset: Ruleset, planet: PlanetDocument, waveSetId: string, near: number): { position: number; wave: number; boss: string } {
  const set = planet.waveSets[waveSetId];
  if (set === undefined) throw new Error(`boss trial: no wave set "${waveSetId}"`);
  const candidates: { position: number; wave: number; boss: string }[] = [];
  set.waves.forEach((ref, i) => {
    if (typeof ref !== "number") return;
    const authored = planet.waves.find((w) => w.wave === ref);
    const boss = authored?.groups.find((g) => Object.hasOwn(ruleset.bosses, g.type))?.type;
    if (boss !== undefined) candidates.push({ position: i + 1, wave: ref, boss });
  });
  const best = candidates.sort((a, b) => Math.abs(a.position - near) - Math.abs(b.position - near) || a.position - b.position)[0];
  if (best === undefined) throw new Error(`boss trial: wave set "${waveSetId}" has no boss wave`);
  return best;
}

/** The planet with the test wave's boss replaced, the wave set cut at the test wave and offering `classes`. */
function trialPlanet(planet: PlanetDocument, waveSetId: string, test: { position: number; wave: number; boss: string }, bossId: string, classes: readonly string[]): PlanetDocument {
  const set = planet.waveSets[waveSetId]!;
  const waves = planet.waves.map((w) =>
    w.wave === test.wave ? { ...w, groups: w.groups.map((g) => (g.type === test.boss ? { ...g, type: bossId } : g)) } : w,
  );
  const cut = { ...set, waves: set.waves.slice(0, test.position), classes: [...classes] };
  return { ...planet, waves, waveSets: { ...planet.waveSets, [waveSetId]: cut } };
}

function margin(ruleset: Ruleset, planet: PlanetDocument, waveSetId: string, position: number): number | null {
  const config = compileBattleConfig(ruleset, planet, waveSetId);
  const policy = competentPolicy(config, { blueprint: deriveBlueprint(config), usePowers: false });
  return measureWaves(config, [position], () => undefined, policy)[0]?.margin ?? null;
}

/**
 * The trial of `bossId` (a boss of `ruleset`) on `planet`'s campaign wave set (or `waveSetId`), in its boss wave
 * nearest `wave` (the boss wave the boss is meant for; default TRIAL_WAVE). `onVariant` hears each variant as it is
 * done (the admin shows progress).
 */
export function bossTrial(
  ruleset: Ruleset,
  planet: PlanetDocument,
  bossId: string,
  options: { readonly wave?: number; readonly waveSetId?: string; readonly onVariant?: (v: BossTrialVariant) => void } = {},
): BossTrialResult {
  if (!Object.hasOwn(ruleset.bosses, bossId)) throw new Error(`boss trial: ruleset ${ruleset.version} has no boss "${bossId}"`);
  const waveSetId = options.waveSetId ?? "campaign";
  const onVariant = options.onVariant ?? (() => undefined);
  const test = testWave(ruleset, planet, waveSetId, options.wave ?? TRIAL_WAVE);
  const all = planet.waveSets[waveSetId]!.classes;
  // C17.4 removes each class but the one a game starts with (a Nova-only board is the baseline, C5), and only a class
  // the child could have by the test wave can be missed there.
  const removable = all.filter((c) => {
    const unlock = ruleset.classes[c]?.unlockAfterWave ?? 0;
    return unlock > 0 && unlock < test.position;
  });
  const variants: BossTrialVariant[] = [];
  for (const without of [null, ...removable]) {
    const classes = without === null ? all : all.filter((c) => c !== without);
    const m = margin(ruleset, trialPlanet(planet, waveSetId, test, bossId, classes), waveSetId, test.position);
    const needed = without === null ? FULL_MARGIN : WITHOUT_MARGIN;
    const v = { without, margin: m, needed, ok: m !== null && m >= needed };
    variants.push(v);
    onVariant(v);
  }
  return { ok: variants.every((v) => v.ok), bossId, wave: test.position, replaced: test.boss, variants };
}
