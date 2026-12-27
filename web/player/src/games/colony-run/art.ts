// Colony Run's pictures (PG1's art, drawn in the house style; docs/art/asset-catalogue.json, atlases atlas-platform and
// atlas-platform-moon). Each entry copies its catalogue entry as the battlefield's table does (game/assets.ts), and
// art.test.ts checks them against it and that every frame exists. The astronauts' idle is the battle idle; the aliens
// are the battlefield's own walks (scope-platform-game.md §2: they read side-on).
import { anim, CENTRE, COMMON_DIR, FEET, still, type ArtAsset } from "@scd/shared/map";
import { ART } from "../../game/assets";
import { type BossKind, SHIELD } from "./boss";
import { POWERS, type PowerKind } from "./powers";

const P = "/assets/platform";
const M = "/assets/platform-moon";
const I = "/assets/platform-ice";
const R = "/assets/platform-mars";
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

/** PG6, PG7: the three worlds' places, in order. */
export const PLACES = ["moon", "ice", "mars"] as const;
export type Place = (typeof PLACES)[number];
export type WorldArt = typeof MOON;

/** A world's own layers and ground (worlds.py draws the Moon's ground in its colours); the colony's metal and the
 *  low-gravity haze are the Moon's. */
function worldArt(name: "ice" | "mars", dir: string): WorldArt {
  return {
    ...MOON,
    sky: still(`${name}-sky`, dir, CORNER, [1920, 1056]),
    hills: still(`${name}-hills`, dir, [0, 1], [1920, 560]),
    near: still(`${name}-near`, dir, [0, 1], [1920, 360]),
    groundTop: still(`${name}-ground-top`, dir, CORNER, TILE),
    groundTop2: still(`${name}-ground-top-2`, dir, CORNER, TILE),
    groundTopLeft: still(`${name}-ground-top-left`, dir, CORNER, TILE),
    groundTopRight: still(`${name}-ground-top-right`, dir, CORNER, TILE),
    groundFill: still(`${name}-ground-fill`, dir, CORNER, TILE),
    groundFill2: still(`${name}-ground-fill-2`, dir, CORNER, TILE),
    groundFillLeft: still(`${name}-ground-fill-left`, dir, CORNER, TILE),
    groundFillRight: still(`${name}-ground-fill-right`, dir, CORNER, TILE),
    crumble: still(`${name}-crumble`, dir, CORNER, TILE),
    rock: still(`${name}-rock-cracked`, dir, CORNER, TILE),
    tunnel: still(`${name}-tunnel`, dir, CORNER, TILE),
  };
}

export const WORLD_ART: Readonly<Record<Place, WorldArt>> = { moon: MOON, ice: worldArt("ice", I), mars: worldArt("mars", R) };

/** PG6: the ice moon's pieces (slippery ice; an icicle hanging, then shaking); PG7: Mars's lava geyser (quiet,
 *  rumbling, erupting twice). */
export const PIECES = {
  slippery: still("ice-slippery", I, CORNER, TILE),
  icicle: anim("icicle", I, 2, [0.5, 0], TILE),
  geyser: anim("geyser", R, 4, FEET, [64, 192]),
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

/** PG3: the bosses, the battlefield's own pictures: Queen Bubbla's walk, wand and bubble (full, then thin); PG6:
 *  Clank's walk with his armour full, cracked and off, and his plates falling; PG7: the Great Glorp armoured, bubbled
 *  (in the bubble), and bare and pink for his charges. */
export const BOSS_ART = {
  walk: ART.bubblaWalk,
  wand: ART.bubblaWand,
  bubbleFull: ART.bossBubbleFull,
  bubbleThin: ART.bossBubbleThin,
  clankFull: ART.clankFull,
  clankCracked: ART.clankCracked,
  clankOff: ART.clankOff,
  clankPlatesFall: ART.clankPlatesFall,
  glorpArmoured: ART.glorpArmoured,
  glorpBubbled: ART.glorpBubbled,
  glorpDash: ART.glorpDash,
} as const;

/** The aliens that patrol, taken in turn along a level (the battlefield's walks). */
export const ALIEN_WALKS: readonly ArtAsset[] = [ART.blobWalk, ART.shellWalk, ART.guardWalk, ART.patchWalk, ART.slimeWalk];

/** Every picture a level with this astronaut loads. */
/** What a level of `place` loads (every world's, with none given). */
export function levelArt(id: AstronautId, place?: Place): ArtAsset[] {
  const worlds = place === undefined ? PLACES.map((p) => WORLD_ART[p]) : [WORLD_ART[place]];
  return [
    ...Object.values(astronautArt(id)),
    ...new Set(worlds.flatMap((w) => Object.values(w))),
    ...Object.values(PIECES),
    ...Object.values(PROPS),
    ...ALIEN_WALKS,
    ...Object.values(POWER_ART),
    ...Object.values(CAPSULES),
    ...Object.values(BOSS_ART),
  ];
}

/** A boss's picture for its shield (questions still to go): Queen Bubbla walks or waves her wand; Clank's armour is
 *  full, then cracked, then off (his plates falling as each goes, PG6); the Great Glorp is armoured, then in his
 *  bubble, then bare and pink, as when he charges (PG7). */
export function bossLook(kind: BossKind, shield: number, wand: boolean, charging: boolean, platesFalling: boolean): ArtAsset {
  if (kind === "clank") {
    if (platesFalling) return BOSS_ART.clankPlatesFall;
    return shield >= SHIELD ? BOSS_ART.clankFull : shield > 0 ? BOSS_ART.clankCracked : BOSS_ART.clankOff;
  }
  if (kind === "glorp") {
    if (charging || shield === 0) return BOSS_ART.glorpDash;
    return shield >= SHIELD ? BOSS_ART.glorpArmoured : BOSS_ART.glorpBubbled;
  }
  return wand ? BOSS_ART.wand : BOSS_ART.walk;
}
