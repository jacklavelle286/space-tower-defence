// A made astronaut's "twin" (Stage AS, AS2; ADR-0059 decisions 4 and 6): the built-in class it plays like. The test
// players buy a made astronaut where their plan has its twin, so a level's balance checks include it; the game plays
// the twin's sound for it. The twin follows from the attack shape alone (C5.2): one alien at a time is Nova, or Orion
// from a 4-tile range at level 1 (the long-range sniper); a slow is Pip; a blast Juno; a colony shield Mira; a boost
// for astronauts nearby Sol.
import type { AttackKind } from "./game-data";

/** The six classes drawn and tuned by hand (C5.1), in the order the shop shows them. */
export const BUILT_IN_CLASSES = ["nova", "pip", "juno", "orion", "mira", "sol"] as const;
export type BuiltInClass = (typeof BUILT_IN_CLASSES)[number];

/** Level-1 range, in tiles, from which a one-alien astronaut plays like Orion instead of Nova. */
export const LONG_RANGE_TILES = 4;

export function isBuiltInClass(id: string): id is BuiltInClass {
  return (BUILT_IN_CLASSES as readonly string[]).includes(id);
}

/** The built-in class `id` plays like: itself for the six, else by its attack shape and level-1 range (tiles). */
export function twinOf(id: string, attack: AttackKind, rangeTiles: number | null): BuiltInClass {
  if (isBuiltInClass(id)) return id;
  switch (attack) {
    case "single":
      return rangeTiles !== null && rangeTiles >= LONG_RANGE_TILES ? "orion" : "nova";
    case "slow":
      return "pip";
    case "blast":
      return "juno";
    case "shield":
      return "mira";
    case "buff":
      return "sol";
  }
}
