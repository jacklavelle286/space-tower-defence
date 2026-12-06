// The alien trait icons (Phase 65d, D10.5): "behaviour is shown by silhouette, equipment, motion and a small trait
// icon; colour is supplementary" (prompt.md:299). Read from the alien's stats, never its type, so a made alien with
// abilities (Stage AB) shows its own. Pure, so it is tested without Phaser; BattleScene draws the icons above each
// alien and the new-alien card puts each beside its line.
import type { AlienStats } from "@scd/game-core";
import { CENTRE, still, type ArtAsset } from "@scd/shared/map";

export type Trait = "flying" | "armour" | "bubbles" | "healer" | "splitter" | "carrier";

const UI_DIR = "/assets/ui";
/** The icon for each trait (catalogue `icon-<trait>`, 32 px). */
export const TRAIT_ICON: Readonly<Record<Trait, ArtAsset>> = {
  flying: still("icon-flying", UI_DIR, CENTRE, [32, 32]),
  armour: still("icon-armour", UI_DIR, CENTRE, [32, 32]),
  bubbles: still("icon-bubbles", UI_DIR, CENTRE, [32, 32]),
  healer: still("icon-healer", UI_DIR, CENTRE, [32, 32]),
  splitter: still("icon-splitter", UI_DIR, CENTRE, [32, 32]),
  carrier: still("icon-carrier", UI_DIR, CENTRE, [32, 32]),
};

/**
 * An alien's traits, in the new-alien card's order (flying, armour, bubbles, healer, then what it releases). One that
 * releases only aliens that never come on their own (a Split Slime's Slimelets) splits; one that releases ordinary
 * aliens (an Alien Craft's Moon Blobs) carries them. A boss shows none: its phases have their own cues (C7).
 */
export function alienTraits(alien: AlienStats, aliens: Readonly<Record<string, AlienStats>>): Trait[] {
  if (alien.boss !== null) return [];
  const out: Trait[] = [];
  if (alien.flying) out.push("flying");
  if (alien.armour > 0) out.push("armour");
  if (alien.bubbles > 0) out.push("bubbles");
  if (alien.healer !== null) out.push("healer");
  if (alien.children.length > 0) out.push(alien.children.every((c) => aliens[c.type]?.descendantOnly === true) ? "splitter" : "carrier");
  return out;
}

/** How the icons sit above an alien: TRAIT_ICON_PX each, side by side, centred, their middle this far above its
 *  feet (the alien's drawn height plus a little). */
export const TRAIT_ICON_PX = 40;
export function traitIconOffsets(count: number, alienHeight: number): [number, number][] {
  const dy = -(alienHeight + TRAIT_ICON_PX / 2 - 4);
  return Array.from({ length: count }, (_, i) => [(i - (count - 1) / 2) * (TRAIT_ICON_PX + 2), dy]);
}
