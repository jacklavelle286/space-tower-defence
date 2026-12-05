// A made alien's abilities (AB1, owner 2026-12-05, ADR-0057): the six the game runs (C6.1), inside
// LIMITS.alienMaker.traits. api/shared/aliens.py trait_problems is the authority; this is the same rules for the page,
// and the plain words each ability is shown with (the editor and the "what it does" card).
import { LIMITS } from "@scd/shared";
import type { AlienTraits } from "../../api";

const T = LIMITS.alienMaker.traits;

export type AbilityKey = keyof AlienTraits;
export const ABILITY_KEYS: readonly AbilityKey[] = ["armour", "bubbles", "flying", "cluster", "healer", "children"];

export const ABILITY_LABEL: Readonly<Record<AbilityKey, string>> = {
  armour: "Armour",
  bubbles: "Bubble shields",
  flying: "Flying",
  cluster: "Arrives in a cluster",
  healer: "Heals others",
  children: "Releases aliens when defeated",
};

/** The starting value when an ability is switched on. */
export function defaultAbility(key: AbilityKey, firstAlien: string): AlienTraits[AbilityKey] {
  switch (key) {
    case "armour":
      return 2;
    case "bubbles":
      return 2;
    case "healer":
      return { amount: 4, radius: 1.5 };
    case "children":
      return [{ type: firstAlien, count: 2 }];
    default:
      return true;
  }
}

/** The most health the alien may have: a releasing alien may be as tough as the Alien Craft (C6.1). */
export function hpMax(traits: AlienTraits): number {
  return traits.children !== undefined ? T.childrenHpMax : LIMITS.alienMaker.hp.max;
}

/** Why these abilities would be refused, in words (empty when they are fine). */
export function abilityProblems(traits: AlienTraits): string[] {
  const problems: string[] = [];
  const count = Object.keys(traits).length;
  if (count > T.max) problems.push(`At most ${T.max} abilities.`);
  const within = (v: number, b: { min: number; max: number }) => Number.isInteger(v) && v >= b.min && v <= b.max;
  if (traits.armour !== undefined && !within(traits.armour, T.armour)) problems.push(`Armour is ${T.armour.min} to ${T.armour.max}.`);
  if (traits.bubbles !== undefined && !within(traits.bubbles, T.bubbles)) problems.push(`Bubble shields are ${T.bubbles.min} to ${T.bubbles.max}.`);
  if (traits.healer !== undefined && !within(traits.healer.amount, T.healer.amount)) problems.push(`A heal is ${T.healer.amount.min} to ${T.healer.amount.max} health.`);
  if (traits.children !== undefined) {
    if (traits.children.length === 0 || traits.children.length > T.children.kindsMax) problems.push(`Release 1 to ${T.children.kindsMax} kinds of alien.`);
    if (traits.children.some((c) => !within(c.count, T.children.count))) problems.push(`Release ${T.children.count.min} to ${T.children.count.max} of each.`);
    if (new Set(traits.children.map((c) => c.type)).size !== traits.children.length) problems.push("Each kind of alien once.");
  }
  return problems;
}

/** What each ability does, in plain words (C6.1's rules), for the editor and the alien's card. */
export function describeAbilities(traits: AlienTraits, nameOf: (alienId: string) => string = (id) => id): string[] {
  const out: string[] = [];
  if (traits.armour !== undefined) out.push(`Armour ${traits.armour}: every hit does ${traits.armour} less damage, but at least 1.`);
  if (traits.bubbles !== undefined) out.push(`${traits.bubbles} bubble shield${traits.bubbles === 1 ? "" : "s"}: each stops one whole hit, then pops.`);
  if (traits.flying === true) out.push("Flies: Juno's blast does half damage to it.");
  if (traits.cluster === true) out.push("Arrives in a tight cluster.");
  if (traits.healer !== undefined) out.push(`Heals other aliens within ${traits.healer.radius} tiles by ${traits.healer.amount} every few seconds.`);
  if (traits.children !== undefined) {
    out.push(`When defeated, releases ${traits.children.map((c) => `${c.count} ${nameOf(c.type)}`).join(" and ")}.`);
  }
  return out;
}
