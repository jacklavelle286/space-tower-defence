// Colony Run's pictures (PG1's art, drawn in the house style; docs/art/asset-catalogue.json, atlases atlas-platform and
// atlas-platform-moon). Each entry copies its catalogue entry as the battlefield's table does (game/assets.ts), and
// art.test.ts checks them against it and that every frame exists. The astronauts' idle is the battle idle; the aliens
// are the battlefield's own walks (scope-platform-game.md §2: they read side-on).
import { anim, CENTRE, COMMON_DIR, FEET, still, type ArtAsset } from "@scd/shared/map";
import { ART } from "../../game/assets";
import { POWERS, type PowerKind } from "./powers";

const P = "/assets/platform";
const M = "/assets/platform-moon";
const TILE = [64, 64] as const;
const CORNER = [0, 0] as const;

/** The six astronauts, at suit level 1 (PD5). */
export const ASTRONAUTS = ["nova", "pip", "juno", "orion", "mira", "sol"] as const;
export type AstronautId = (typeof ASTRONAUTS)[number];

export interface AstronautArt {
  readonly idle: ArtAsset;
  readonly run: ArtAsset;
  readonly jump: ArtAsset;
  readonly fall: ArtAsset;
  readonly bump: ArtAsset;
}

export function astronautArt(id: AstronautId): AstronautArt {
  const size = id === "sol" ? ([128, 192] as const) : ([128, 128] as const);
  return {
    idle: anim(`${id}-l1-idle`, COMMON_DIR, 4, FEET, size),
    run: anim(`${id}-l1-run`, P, 6, FEET, size),
    jump: still(`${id}-l1-jump`, P, FEET, size),
    fall: still(`${id}-l1-fall`, P, FEET, size),
    bump: still(`${id}-l1-bump`, P, FEET, size),
  };
}

/** World 1, the Moon: three layers that repeat across, the tiles, and the props. */
export const MOON = {
  sky: still("moon-sky", M, CORNER, [1920, 1056]),
  hills: still("moon-hills", M, [0, 1], [1920, 560]),
  near: still("moon-near", M, [0, 1], [1920, 360]),
  groundTop: still("moon-ground-top", M, CORNER, TILE),
  groundTop2: still("moon-ground-top-2", M, CORNER, TILE),
  groundTopLeft: still("moon-ground-top-left", M, CORNER, TILE),
  groundTopRight: still("moon-ground-top-right", M, CORNER, TILE),
  groundFill: still("moon-ground-fill", M, CORNER, TILE),
  groundFill2: still("moon-ground-fill-2", M, CORNER, TILE),
  groundFillLeft: still("moon-ground-fill-left", M, CORNER, TILE),
  groundFillRight: still("moon-ground-fill-right", M, CORNER, TILE),
  walkwayLeft: still("moon-platform-left", M, CORNER, TILE),
  walkwayMid: still("moon-platform-mid", M, CORNER, TILE),
  walkwayRight: still("moon-platform-right", M, CORNER, TILE),
  // PG2B's level pieces.
  moverLeft: still("moon-mover-left", M, CORNER, TILE),
  moverMid: still("moon-mover-mid", M, CORNER, TILE),
  moverRight: still("moon-mover-right", M, CORNER, TILE),
  fallerLeft: still("moon-faller-left", M, CORNER, TILE),
  fallerMid: still("moon-faller-mid", M, CORNER, TILE),
  fallerRight: still("moon-faller-right", M, CORNER, TILE),
  crumble: still("moon-crumble", M, CORNER, TILE),
  rock: still("moon-rock-cracked", M, CORNER, TILE),
  lowGravity: anim("low-gravity", M, 4, CORNER, TILE),
  // PG4B's level pieces.
  tunnel: still("moon-tunnel", M, CORNER, TILE),
  rail: still("moon-rail", M, CORNER, TILE),
} as const;

export const PROPS = {
  gateClosed: anim("gate-closed", P, 4, FEET, [64, 256]),
  gateOpening: anim("gate-opening", P, 4, FEET, [64, 256]),
  gateOpen: still("gate-open", P, FEET, [64, 256]),
  beaconOff: still("beacon-off", P, FEET, [64, 128]),
  beaconOn: anim("beacon-on", P, 4, FEET, [64, 128]),
  crystal: anim("star-crystal", P, 4, CENTRE, [64, 64]),
  crystalPop: anim("fx-crystal-collect", P, 6, CENTRE, [128, 128]),
  airlockClosed: still("airlock-closed", P, FEET, [192, 192]),
  airlockOpen: still("airlock-open", P, FEET, [192, 192]),
  // PG2B's level pieces.
  bouncePad: anim("bounce-pad", P, 3, FEET, [64, 64]),
  bubble: anim("oxygen-bubble", P, 4, CENTRE, [64, 64]),
  bubblePop: anim("fx-bubble-pop", P, 5, CENTRE, [128, 128]),
  rubble: anim("fx-rubble", P, 5, CENTRE, [128, 128]),
} as const;

/** PG4A's power-ups: the supply pod (full and empty, one tile), a capsule for each, the shots, the burst a shot makes
 *  (pale, tinted by the scene), and what a frozen or caught alien wears. */
export const POWER_ART = {
  pod: anim("supply-pod", P, 2, CORNER, TILE),
  podEmpty: still("supply-pod-empty", P, CORNER, TILE),
  plasma: anim("shot-plasma", P, 2, CENTRE, [48, 48]),
  frost: anim("shot-frost", P, 2, CENTRE, [48, 48]),
  bubble: still("shot-bubble", P, CENTRE, [64, 64]),
  orbit: anim("shot-orbit", P, 4, CENTRE, [48, 48]),
  comet: anim("shot-comet", P, 2, CENTRE, [64, 64]),
  zap: anim("fx-zap", P, 4, CENTRE, [128, 128]),
  ice: still("ice-block", P, FEET, [64, 64]),
  trap: still("trap-bubble", P, CENTRE, [64, 64]),
  // PG4B: what the astronaut wears with the rocket pack and the moon boots.
  rocketPack: anim("rocket-pack", P, 2, CENTRE, [64, 64]),
  boots: still("moon-boots", P, FEET, [64, 32]),
  // PG4C: the satellite buddy.
  buddy: anim("satellite-buddy", P, 2, CENTRE, [48, 48]),
} as const;

export const CAPSULES: Readonly<Record<PowerKind, ArtAsset>> = Object.fromEntries(
  POWERS.map((kind) => [kind, still(`capsule-${kind}`, P, CENTRE, [64, 64])]),
) as Record<PowerKind, ArtAsset>;

/** PG3: World 1's boss, Queen Bubbla: the battlefield's own walk, wand and bubble (full, then thin). */
export const BOSS_ART = {
  walk: ART.bubblaWalk,
  wand: ART.bubblaWand,
  bubbleFull: ART.bossBubbleFull,
  bubbleThin: ART.bossBubbleThin,
} as const;

/** The aliens that patrol, taken in turn along a level (the battlefield's walks). */
export const ALIEN_WALKS: readonly ArtAsset[] = [ART.blobWalk, ART.shellWalk, ART.guardWalk, ART.patchWalk, ART.slimeWalk];

/** Every picture a level with this astronaut loads. */
export function levelArt(id: AstronautId): ArtAsset[] {
  return [...Object.values(astronautArt(id)), ...Object.values(MOON), ...Object.values(PROPS), ...ALIEN_WALKS, ...Object.values(POWER_ART), ...Object.values(CAPSULES), ...Object.values(BOSS_ART)];
}
