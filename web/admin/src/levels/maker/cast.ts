// Who is in a made level (Stage AB, AB5; owner 2026-12-05: "retain the ability to complete full levels with one click
// if i have created aliens, bosses, backgrounds etc beforehand"). The built-in bosses are the ones in the repo's
// ruleset (the five); every other boss in the live ruleset was made here. A published made boss passed the boss trial
// in the boss wave it is meant for (ADR-0057 decision 5), so the makers offer it for that wave only.
//
// Make it all for me (and again): each boss wave is "one of mine made for this wave, picked by the level number, else
// the built-in one" unless chosen (Make it all again starts from the open level's bosses); the backdrop is "one of my approved backgrounds, picked by the number, else
// Moonbeam ground" unless chosen; every published made alien is in the waves (as before, AM1). Make the waves for me
// keeps the five unless the owner picks made ones. Endless mode is not made here: its boss cycle is the ruleset's
// (the five; publishBoss never changes it).
//
// AS4 (ADR-0059 decision 5): astronauts. Nova is in every level. Each of the other five built-in astronauts is a slot:
// left to the maker, a slot gets one of the owner's published astronauts that plays like it (its twin), picked by the
// level number, else the built-in one; or the owner picks the built-in one or any of theirs. A made astronaut whose
// first letter is another's in the level (the shop's keys), or that is already in, leaves its slot to the built-in
// one, and the notes say so. The test players buy it as its twin, so tuning and the challenges include it.
import { BUILT_IN_CLASSES, isBuiltInClass, twinOf, type BuiltInClass, type Ruleset } from "@scd/game-core";
import type { AdminApi } from "../../api";
import { REPO_RULESET } from "../levelFile";

/** The boss waves of the 50 (C7). */
export const BOSS_WAVES = [10, 20, 30, 40, 50] as const;
export type BossWave = (typeof BOSS_WAVES)[number];

/** A choice for a boss wave or the backdrop: AUTO (mine if any, by the number), BUILT_IN, or an ID. */
export const AUTO = "auto";
export const BUILT_IN = "built-in";

export interface MadeBossInfo {
  readonly bossId: string;
  readonly name: string;
  /** The boss wave it was tried in and is meant for. */
  readonly wave: number;
}

/** What the owner has made, as the makers offer it. */
export interface Cast {
  readonly madeBosses: readonly MadeBossInfo[];
  readonly backgrounds: readonly { readonly id: string; readonly name: string }[];
}

export const NO_CAST: Cast = { madeBosses: [], backgrounds: [] };

/** The built-in astronauts a made one can stand in for (Nova stays in every level). */
export const ASTRONAUT_SLOTS = BUILT_IN_CLASSES.filter((c) => c !== "nova");
export type AstronautSlot = Exclude<BuiltInClass, "nova">;

export interface CastChoice {
  /** Per boss wave: AUTO, BUILT_IN or a boss ID. A wave left out is AUTO. */
  readonly bosses: Partial<Record<BossWave, string>>;
  /** Per built-in astronaut: AUTO, BUILT_IN or a made astronaut's ID. A slot left out is AUTO. */
  readonly astronauts?: Partial<Record<AstronautSlot, string>>;
  /** AUTO, BUILT_IN (Moonbeam ground) or an approved background's picture ID. */
  readonly backdrop: string;
}

export const AUTO_CHOICE: CastChoice = { bosses: {}, backdrop: AUTO };
/** Make the waves for me: the five, unless chosen. */
export const BUILT_IN_CHOICE: CastChoice = {
  bosses: Object.fromEntries(BOSS_WAVES.map((w) => [w, BUILT_IN])),
  astronauts: Object.fromEntries(ASTRONAUT_SLOTS.map((c) => [c, BUILT_IN])),
  backdrop: BUILT_IN,
};

/** The published made bosses (with the wave each is for) and the approved backgrounds; nothing when either cannot be read. */
export async function loadCast(api: Pick<AdminApi, "listBosses" | "listPictures">): Promise<Cast> {
  const [bosses, backgrounds] = await Promise.all([
    api.listBosses().then(
      (list) => list.bosses.filter((b) => b.status === "PUBLISHED").map((b) => ({ bossId: b.bossId, name: b.name, wave: b.wave })),
      () => [],
    ),
    api.listPictures("APPROVED", "background").then(
      (list) => list.pictures.map((p) => ({ id: p.id, name: p.name })),
      () => [],
    ),
  ]);
  return { madeBosses: bosses, backgrounds };
}

/** The built-in bosses in the live ruleset, weakest first: King Wobble for wave 10 ... the Great Glorp for wave 50. */
export function builtInBosses(ruleset: Ruleset): string[] {
  return Object.keys(ruleset.bosses)
    .filter((id) => Object.hasOwn(REPO_RULESET.bosses, id))
    .sort((a, b) => (ruleset.bosses[a]?.hp ?? 0) - (ruleset.bosses[b]?.hp ?? 0));
}

/** The made aliens in the live ruleset (published here, AM1), as introductionOrder would list them. */
export function madeAliens(ruleset: Ruleset): string[] {
  return Object.keys(ruleset.aliens).filter((id) => !Object.hasOwn(REPO_RULESET.aliens, id) && ruleset.aliens[id]?.descendantOnly === false);
}

/** My bosses for `wave`: published, in the live ruleset (so the game knows them), meant for that wave. */
export function madeBossesFor(ruleset: Ruleset, cast: Cast, wave: number): MadeBossInfo[] {
  return cast.madeBosses.filter((b) => b.wave === wave && Object.hasOwn(ruleset.bosses, b.bossId));
}

/** A pick from `n` things by the level number and a salt: the same number picks the same. */
const pick = (seed: number, salt: number, n: number): number => (((seed * 7919 + salt * 104729) % n) + n) % n;

/** The five bosses for waves 10 to 50. */
export function bossesFor(ruleset: Ruleset, cast: Cast, choice: CastChoice, seed: number): string[] {
  const builtIn = builtInBosses(ruleset);
  return BOSS_WAVES.map((wave, i) => {
    const fallback = builtIn[Math.min(i, builtIn.length - 1)] ?? "";
    const chosen = choice.bosses[wave] ?? AUTO;
    if (chosen === BUILT_IN) return fallback;
    if (chosen !== AUTO) return Object.hasOwn(ruleset.bosses, chosen) ? chosen : fallback;
    const mine = madeBossesFor(ruleset, cast, wave);
    return mine.length === 0 ? fallback : (mine[pick(seed, wave, mine.length)]?.bossId ?? fallback);
  });
}

/** The map's backdrop: a picture ID, or null for Moonbeam ground. */
export function backdropFor(cast: Cast, choice: CastChoice, seed: number): string | null {
  if (choice.backdrop === BUILT_IN) return null;
  if (choice.backdrop !== AUTO) return choice.backdrop;
  return cast.backgrounds.length === 0 ? null : (cast.backgrounds[pick(seed, 1, cast.backgrounds.length)]?.id ?? null);
}

/** Make it all again keeps what the open level has: the boss at each boss wave (built-in or made) and its backdrop. A
 *  level without waves starts from AUTO. */
export function choiceFromLevel(
  ruleset: Ruleset,
  level: {
    readonly waves?: readonly { readonly wave: number; readonly groups: readonly { readonly type: string }[] }[];
    readonly map: { readonly art: { readonly backdrop: string | null } };
    readonly waveSets?: Readonly<Record<string, { readonly classes: readonly string[] }>>;
  },
): CastChoice {
  const bosses: Partial<Record<BossWave, string>> = {};
  const builtIn = builtInBosses(ruleset);
  BOSS_WAVES.forEach((wave, i) => {
    const boss = level.waves?.find((w) => w.wave === wave)?.groups.find((g) => Object.hasOwn(ruleset.bosses, g.type))?.type;
    // The wave's usual built-in boss reads as BUILT_IN; any other boss (a built-in one moved, or one of mine) by its ID.
    if (boss !== undefined) bosses[wave] = boss === builtIn[Math.min(i, builtIn.length - 1)] ? BUILT_IN : boss;
  });
  const astronauts = astronautChoiceFromLevel(ruleset, level.waveSets?.["campaign"]?.classes);
  return { bosses, ...(Object.keys(astronauts).length > 0 ? { astronauts } : {}), backdrop: level.map.art.backdrop ?? BUILT_IN };
}

/** The bosses in words, for the maker's notes: "King Wobble, Grumble (yours), ...". */
export function bossNotes(ruleset: Ruleset, bosses: readonly string[]): string {
  return bosses.map((id) => `${ruleset.bosses[id]?.name ?? id}${Object.hasOwn(REPO_RULESET.bosses, id) ? "" : " (yours)"}`).join(", ");
}

// --- Astronauts (AS4) ---------------------------------------------------------------------------------------------

/** The made astronauts in the live ruleset (published here, AS3), in ID order. */
export function madeAstronauts(ruleset: Ruleset): string[] {
  return Object.keys(ruleset.classes)
    .filter((id) => !isBuiltInClass(id))
    .sort();
}

/** The built-in astronaut a made one plays like (game-core twinOf, from its level-1 range). */
export function twinIn(ruleset: Ruleset, id: string): BuiltInClass | null {
  const c = ruleset.classes[id];
  const first = c?.levels[0];
  return c === undefined ? null : twinOf(id, c.attack, first !== undefined && "range" in first ? first.range : null);
}

/** My astronauts that play like `slot`. */
export function madeAstronautsFor(ruleset: Ruleset, slot: AstronautSlot): string[] {
  return madeAstronauts(ruleset).filter((id) => twinIn(ruleset, id) === slot);
}

const initial = (ruleset: Ruleset, id: string): string => (ruleset.classes[id]?.name ?? id).charAt(0).toLowerCase();
const nameIn = (ruleset: Ruleset, id: string): string => ruleset.classes[id]?.name ?? id;

/**
 * The campaign's astronauts: `base` (the live campaign card's, in its order) with each slot resolved from `choice`;
 * Nova and any class not a slot kept as they are. With the notes: who is in, and a made astronaut left out and why.
 */
export function astronautsFor(ruleset: Ruleset, base: readonly string[], choice: CastChoice, seed: number): { classes: string[]; notes: string[] } {
  const wanted = new Map<string, string>(); // slot -> who
  ASTRONAUT_SLOTS.forEach((slot, i) => {
    const chosen = choice.astronauts?.[slot] ?? AUTO;
    if (chosen === BUILT_IN) return;
    if (chosen !== AUTO) {
      if (Object.hasOwn(ruleset.classes, chosen) && !isBuiltInClass(chosen)) wanted.set(slot, chosen);
      return;
    }
    const mine = madeAstronautsFor(ruleset, slot);
    if (mine.length > 0) wanted.set(slot, mine[pick(seed, 100 + i, mine.length)]!);
  });
  const notes: string[] = [];
  let classes = [...base];
  for (const slot of ASTRONAUT_SLOTS) {
    const who = wanted.get(slot);
    const at = classes.indexOf(slot);
    if (who === undefined || at < 0) continue;
    const others = classes.filter((c) => c !== slot);
    const clash = others.find((c) => c === who || initial(ruleset, c) === initial(ruleset, who));
    if (clash !== undefined) {
      notes.push(
        clash === who
          ? `${nameIn(ruleset, who)} is already in, so ${nameIn(ruleset, slot)} stays.`
          : `${nameIn(ruleset, who)} starts with the same letter as ${nameIn(ruleset, clash)}, so ${nameIn(ruleset, slot)} stays.`,
      );
      continue;
    }
    classes = classes.map((c) => (c === slot ? who : c));
  }
  const swapped = classes.filter((c) => !isBuiltInClass(c));
  if (swapped.length > 0) {
    const was = (id: string): string => ASTRONAUT_SLOTS.find((slot) => base.includes(slot) && !classes.includes(slot) && wanted.get(slot) === id) ?? "";
    notes.unshift(`Your astronauts: ${swapped.map((id) => `${nameIn(ruleset, id)} (in place of ${nameIn(ruleset, was(id))})`).join(", ")}.`);
  }
  return { classes, notes };
}

/** Make it all again keeps the open level's astronauts: a slot missing from its campaign is filled by the made
 *  astronaut that took it (its twin first, else the next one left). */
export function astronautChoiceFromLevel(ruleset: Ruleset, classes: readonly string[] | undefined): Partial<Record<AstronautSlot, string>> {
  if (classes === undefined) return {};
  const out: Partial<Record<AstronautSlot, string>> = {};
  const made = classes.filter((c) => !isBuiltInClass(c));
  const missing = ASTRONAUT_SLOTS.filter((slot) => !classes.includes(slot));
  for (const slot of ASTRONAUT_SLOTS) if (classes.includes(slot)) out[slot] = BUILT_IN;
  for (const slot of missing) {
    const i = made.findIndex((id) => twinIn(ruleset, id) === slot);
    if (i >= 0) out[slot] = made.splice(i, 1)[0]!;
  }
  for (const slot of missing) if (out[slot] === undefined && made.length > 0) out[slot] = made.shift()!;
  return out;
}
