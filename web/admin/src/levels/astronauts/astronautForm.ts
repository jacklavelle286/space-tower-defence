// The astronaut maker's model (Stage AS, AS3; ADR-0059): the bounds a made astronaut keeps, read from the live
// ruleset's six built-in classes, the same checks as api/shared/astronauts.py (the authority; this says the same things
// earlier, in words), and each level in plain words. Both languages run contracts/fixtures/astronaut-maker/cases.json,
// and `value` does its arithmetic in the same order as the Python, so the two decide alike at the edge.
import { LIMITS } from "@scd/shared";
import { BUILT_IN_CLASSES, twinOf, type BuiltInClass } from "@scd/game-core";
import type { AstronautAttack, AstronautFields, AstronautLevel, GameAstronaut, MakerBounds, ShapeBounds } from "../../api";

export const A = LIMITS.astronautMaker;
export const ASTRONAUT_ID = new RegExp(A.idPattern, "u");
export const ATTACKS: readonly AstronautAttack[] = ["single", "slow", "blast", "shield", "buff"];
const ATTACKERS: readonly AstronautAttack[] = ["single", "slow", "blast"];
/** Each shape's stats besides cost, as the ruleset's levels name them. */
export const SHAPE_STATS: Readonly<Record<AstronautAttack, readonly string[]>> = {
  single: ["range", "period", "damage"],
  slow: ["range", "period", "damage", "slowPct", "slowDuration", "slowRadius"],
  blast: ["range", "period", "damage", "splashRadius"],
  shield: ["shieldPoints", "period", "repairOnWaveClear"],
  buff: ["buffPct", "radius"],
};
const WHOLE = new Set(["cost", "damage", "slowPct", "shieldPoints", "repairOnWaveClear", "buffPct"]);
const COMMON = ["range", "period", "damage"];

export type Problem = { readonly field: string; readonly rule: string };
type Span = readonly [number, number];
/** A ruleset class as the bounds read it (the raw JSON, or R72's `game` entries). */
type ClassLike = { readonly attack: string; readonly unlockAfterWave: number; readonly deployCap: number | null; readonly levels: readonly Readonly<Record<string, number>>[] };

export function stepOf(attack: AstronautAttack, stat: string): number {
  const key = attack === "shield" && stat === "period" ? "shieldPeriod" : stat === "radius" ? "buffRadius" : stat;
  return (A.steps as Record<string, number>)[key]!;
}

/** What level n (0-based) gives for what it has cost to reach it: damage per second times range (single, slow,
 *  blast), shield points per second (shield), boost times its area (buff), each per credit paid for levels 1 to n. */
export function value(attack: string, levels: readonly Readonly<Record<string, number>>[], n: number): number {
  let invested = 0;
  for (let i = 0; i <= n; i += 1) invested += levels[i]!["cost"]!;
  const level = levels[n]!;
  if ((ATTACKERS as readonly string[]).includes(attack)) return (level["damage"]! / level["period"]!) * level["range"]! / invested;
  if (attack === "shield") return level["shieldPoints"]! / level["period"]! / invested;
  return level["buffPct"]! * level["radius"]! * level["radius"]! / invested;
}

const span = (values: readonly number[]): Span => [Math.min(...values), Math.max(...values)];

/** The bounds from the ruleset's six built-in classes (those it has); a shape none of them has is not offered. */
export function makerBounds(classes: Readonly<Record<string, ClassLike>>): MakerBounds {
  const six = Object.entries(classes).filter(([id]) => (BUILT_IN_CLASSES as readonly string[]).includes(id)).map(([, c]) => c);
  if (six.length === 0) return { shapes: {}, cost: [], common: {}, unlockMax: 0 };
  const attackers = six.filter((c) => (ATTACKERS as readonly string[]).includes(c.attack));
  const common: Record<string, Span> = {};
  if (attackers.length > 0) for (const s of COMMON) common[s] = span(attackers.flatMap((c) => c.levels.map((lv) => lv[s]!)));
  const cost = Array.from({ length: A.levels }, (_, n) => span(six.map((c) => c.levels[n]!["cost"]!)));
  const unlockMax = Math.max(...six.map((c) => c.unlockAfterWave));
  const shapes: Partial<Record<AstronautAttack, ShapeBounds>> = {};
  for (const attack of ATTACKS) {
    const models = six.filter((c) => c.attack === attack);
    if (models.length === 0) continue;
    const stats: Record<string, Span> = {};
    for (const s of SHAPE_STATS[attack]) {
      stats[s] = COMMON.includes(s) && ATTACKERS.includes(attack) ? common[s]! : span(models.flatMap((c) => c.levels.map((lv) => lv[s]!)));
    }
    const caps = models.map((c) => c.deployCap);
    shapes[attack] = {
      stats,
      unlock: [Math.min(...models.map((c) => c.unlockAfterWave)), unlockMax],
      deployCap: { max: Math.max(0, ...caps.filter((x): x is number => x !== null)), none: caps.includes(null) },
      value: Array.from({ length: A.levels }, (_, n) => Math.max(...models.map((c) => value(attack, c.levels, n)))),
      repair: Array.from({ length: A.levels }, (_, n) => Math.max(...models.map((c) => c.levels[n]!["repairOnWaveClear"] ?? 0))),
    };
  }
  return { shapes, cost, common, unlockMax };
}

/** null when `v` is a number inside `range` on a multiple of `step`; else the rule it breaks (as the Python's _in). */
function within(v: unknown, range: Span, step: number, whole: boolean): string | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return "type";
  if (whole && !Number.isInteger(v)) return "step";
  if (Math.abs(v / step - Math.round(v / step)) > 1e-9) return "step";
  if (v < range[0] || v > range[1]) return "range";
  return null;
}

const readable = (v: unknown, most: number): boolean =>
  typeof v === "string" && [...v].length >= 1 && [...v].length <= most && v === v.trim() && !/[\p{C}<>{}]/u.test(v);

/** What is wrong with a made astronaut, as {field, rule} (api/shared/astronauts.py astronaut_problems). */
export function astronautProblems(body: Readonly<Record<string, unknown>>, bounds: MakerBounds): Problem[] {
  const out: Problem[] = [];
  const name = body["name"];
  if (!readable(name, A.nameMaxLength)) out.push({ field: "name", rule: "length" });
  else {
    const first = (name as string).charAt(0).toLowerCase();
    if (!(first >= "a" && first <= "z") || (A.reservedInitials as readonly string[]).includes(first)) out.push({ field: "name", rule: "initial" });
  }
  if (!readable(body["role"], A.roleMaxLength)) out.push({ field: "role", rule: "length" });
  const attack = body["attack"];
  const shape = typeof attack === "string" ? bounds.shapes[attack as AstronautAttack] : undefined;
  if (shape === undefined) return [...out, { field: "attack", rule: "enum" }];
  const kind = attack as AstronautAttack;
  if (within(body["unlockAfterWave"], shape.unlock, 1, true) !== null) out.push({ field: "unlockAfterWave", rule: "range" });
  const cap = body["deployCap"];
  if (cap === null || cap === undefined) {
    if (!shape.deployCap.none) out.push({ field: "deployCap", rule: "range" });
  } else if (within(cap, [1, shape.deployCap.max], 1, true) !== null) out.push({ field: "deployCap", rule: "range" });
  const levels = body["levels"];
  if (!Array.isArray(levels) || levels.length !== A.levels) return [...out, { field: "levels", rule: "count" }];
  const stats = SHAPE_STATS[kind];
  let wholeLevels = true;
  levels.forEach((level: unknown, n) => {
    const at = `levels[${n}]`;
    const keys = level !== null && typeof level === "object" ? Object.keys(level) : null;
    if (keys === null || keys.length !== stats.length + 1 || !["cost", ...stats].every((k) => keys.includes(k))) {
      out.push({ field: at, rule: "shape" });
      wholeLevels = false;
      return;
    }
    const lv = level as Record<string, unknown>;
    const found: Problem[] = [];
    const costRule = within(lv["cost"], bounds.cost[n]!, stepOf(kind, "cost"), true);
    if (costRule !== null) found.push({ field: `${at}.cost`, rule: costRule });
    for (const stat of stats) {
      let range = shape.stats[stat]!;
      if (stat === "repairOnWaveClear") range = [range[0], Math.min(range[1], shape.repair[n]!)];
      const rule = within(lv[stat], range, stepOf(kind, stat), WHOLE.has(stat));
      if (rule !== null) found.push({ field: `${at}.${stat}`, rule });
    }
    out.push(...found);
    wholeLevels = wholeLevels && found.length === 0;
  });
  if (wholeLevels) {
    const plain = levels as Record<string, number>[];
    for (let n = 0; n < A.levels; n += 1) {
      if (value(kind, plain, n) > shape.value[n]! * (1 + 1e-9)) out.push({ field: `levels[${n}]`, rule: "too_good" });
    }
  }
  return out;
}

// --- Words --------------------------------------------------------------------------------------------------------

export const ATTACK_WORDS: Readonly<Record<AstronautAttack, string>> = {
  single: "Zaps one alien at a time",
  slow: "Slows aliens down",
  blast: "Hits a group with a blast",
  shield: "Tops up the colony's shield",
  buff: "Makes astronauts nearby stronger",
};

export const STAT_LABEL: Readonly<Record<string, string>> = {
  cost: "Cost (credits)",
  range: "Reach (tiles)",
  period: "Seconds between goes",
  damage: "Damage",
  slowPct: "Slows by %",
  slowDuration: "Slow lasts (s)",
  slowRadius: "Slow reach (tiles)",
  splashRadius: "Blast size (tiles)",
  shieldPoints: "Shield points",
  repairOnWaveClear: "Repairs after a wave",
  buffPct: "Boost %",
  radius: "Boost reach (tiles)",
};

const cap = (s: string): string => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;
export const twinName = (twin: BuiltInClass): string => cap(twin);

/** The built-in class it plays like (the test players buy it as this one; it uses its sounds). */
export function twinOfFields(fields: AstronautFields): BuiltInClass {
  return twinOf("", fields.attack, fields.levels[0]?.["range"] ?? null);
}

const reserved = (): string => A.reservedInitials.map((c) => c.toUpperCase()).join(", ");

/** One problem in words. */
export function problemText(p: Problem, fields: AstronautFields, bounds: MakerBounds): string {
  const shape = bounds.shapes[fields.attack];
  const level = /^levels\[(\d)\](?:\.(\w+))?$/u.exec(p.field);
  if (level !== null) {
    const n = Number(level[1]);
    const stat = level[2];
    if (stat === undefined) {
      if (p.rule === "too_good") {
        const best = shape?.value[n] ?? 0;
        const pct = best > 0 ? Math.round((value(fields.attack, fields.levels, n) / best) * 100) : 0;
        return `Level ${n + 1} is too good for its price: ${pct}% of the best of the six at level ${n + 1}. Make it weaker or dearer.`;
      }
      return `Level ${n + 1} has the wrong stats for what it does.`;
    }
    const range = stat === "cost" ? bounds.cost[n] : shape?.stats[stat];
    const top = stat === "repairOnWaveClear" && range !== undefined ? Math.min(range[1], shape?.repair[n] ?? 0) : range?.[1];
    const steps = p.rule === "step" ? `, in steps of ${stepOf(fields.attack, stat)}` : "";
    return `Level ${n + 1}: ${STAT_LABEL[stat] ?? stat} is ${range?.[0] ?? "?"} to ${top ?? "?"}${steps}.`;
  }
  switch (p.field) {
    case "name":
      return p.rule === "initial"
        ? `The name starts with a letter, not ${reserved()}: children press its first letter to pick it, and those keys do other things.`
        : `The name is 1 to ${A.nameMaxLength} letters, with no space at either end.`;
    case "role":
      return `The role is 1 to ${A.roleMaxLength} letters, with no space at either end.`;
    case "attack":
      return "Pick what it does.";
    case "unlockAfterWave":
      return `It joins after wave ${shape?.unlock[0] ?? 0} to ${shape?.unlock[1] ?? 0}.`;
    case "deployCap":
      return shape?.deployCap.none ? `At most 1 to ${shape.deployCap.max} on the map, or no limit.` : `At most 1 to ${shape?.deployCap.max ?? 0} on the map.`;
    default:
      return `${p.field}: ${p.rule}.`;
  }
}

/** One level in words, as the operator checks it. */
export function describeLevel(fields: AstronautFields, n: number): string {
  const lv = fields.levels[n];
  if (lv === undefined) return "";
  const s = (k: string): number => lv[k] ?? 0;
  const every = `every ${s("period")} s`;
  let what: string;
  switch (fields.attack) {
    case "single":
      what = `zaps one alien for ${s("damage")} ${every}, reaching ${s("range")} tiles`;
      break;
    case "slow":
      what = `hits for ${s("damage")} ${every}, reaching ${s("range")} tiles, and slows aliens within ${s("slowRadius")} tiles by ${s("slowPct")}% for ${s("slowDuration")} s`;
      break;
    case "blast":
      what = `throws a blast ${s("splashRadius")} tiles wide for ${s("damage")} ${every}, reaching ${s("range")} tiles`;
      break;
    case "shield":
      what = `adds ${s("shieldPoints")} to the colony's shield ${every}${s("repairOnWaveClear") > 0 ? `, and repairs ${s("repairOnWaveClear")} after each wave` : ""}`;
      break;
    case "buff":
      what = `makes astronauts within ${s("radius")} tiles ${s("buffPct")}% stronger`;
      break;
  }
  return `Level ${n + 1} (${s("cost")} credits): ${what}.`;
}

/** Level n's value for its price against the best of the six, in words. */
export function valueWords(fields: AstronautFields, bounds: MakerBounds, n: number): string {
  const best = bounds.shapes[fields.attack]?.value[n];
  if (best === undefined || best <= 0) return "";
  const pct = Math.round((value(fields.attack, fields.levels, n) / best) * 100);
  return `Value for its price: ${pct}% of the best of the six at level ${n + 1}${pct > 100 ? " (too good)" : ""}.`;
}

/** A new astronaut: a copy of a class's shape, levels, unlock and cap, with its own name and role. */
export function copyOf(model: GameAstronaut, name: string, role: string): AstronautFields {
  return {
    name,
    role,
    attack: model.attack,
    unlockAfterWave: model.unlockAfterWave,
    deployCap: model.deployCap,
    levels: model.levels.map((lv) => ({ ...lv })),
  };
}

/** The fields as R73/R74 take them. */
export function cleanFields(fields: AstronautFields): AstronautFields {
  return { ...fields, name: fields.name.trim(), role: fields.role.trim(), levels: fields.levels.map((lv) => ({ ...lv })) };
}

/** Change a level's stat. */
export function withStat(fields: AstronautFields, n: number, stat: string, v: number): AstronautFields {
  return { ...fields, levels: fields.levels.map((lv, i) => (i === n ? ({ ...lv, [stat]: v } as AstronautLevel) : lv)) };
}

export const levelsDrawn = (art: readonly (readonly string[])[]): number => art.filter((f) => f.length === A.idleFrames + A.actionFrames).length;
