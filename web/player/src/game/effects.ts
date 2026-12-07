// The class effects (Phase 65c, D10.4): what a shot, a shield pulse or a boost looks like on the battlefield. Pure, so
// it is tested without Phaser; BattleScene plays what this returns. A made astronaut looks like its twin (Stage AS,
// ADR-0059 decision 6), as it already sounds like it. Cosmetic only: the simulation's hits land at once (C2.4), and
// nothing here changes when or how hard anything hits.
import { UNITS_PER_TILE, type BuiltInClass, type ClassStats } from "@scd/game-core";
import { TILE_PX } from "@scd/shared/map";
import { AFTER_M1_ART, beamArt, type ArtAsset } from "./assets";

/** How one shot looks. */
export type ShotLook =
  /** A beam or tracer from the gadget to the target, shown for a moment (Nova, Orion). */
  | { readonly kind: "beam"; readonly art: ArtAsset; readonly from: readonly [number, number] }
  /** A frost puff on the target, and at level 3 a ring on the ground the slow radius each way (Pip). */
  | { readonly kind: "frost"; readonly ringAcross: number | null }
  /** A comet flying from the launcher to the target, then a blast ring the splash radius each way (Juno). */
  | { readonly kind: "comet"; readonly from: readonly [number, number]; readonly blast: ArtAsset; readonly blastAcross: number };

/** Where each class's gadget is, relative to its feet with the astronaut facing right (art fit, 128 px sprites). */
export const GADGET: Readonly<Record<"nova" | "orion" | "juno", readonly [number, number]>> = {
  nova: [34, -46],
  orion: [36, -98],
  juno: [-22, -104],
};

/** A radius in squared simulation units as a distance in pixels. */
export function radiusPx(radiusSq: number): number {
  return (Math.sqrt(radiusSq) * TILE_PX) / UNITS_PER_TILE;
}

const BLAST: readonly ArtAsset[] = [AFTER_M1_ART.junoBlast1, AFTER_M1_ART.junoBlast2, AFTER_M1_ART.junoBlast3];

/** How a shot of `cls` at `level` looks, by its twin; null for a class that does not shoot. */
export function shotLook(twin: BuiltInClass | null, cls: ClassStats, level: number): ShotLook | null {
  const shot = cls.levels.find((l) => l.level === level)?.shot ?? null;
  if (shot === null || twin === null) return null;
  switch (twin) {
    case "nova":
      return { kind: "beam", art: beamArt(level), from: GADGET.nova };
    case "orion":
      return { kind: "beam", art: AFTER_M1_ART.orionShot, from: GADGET.orion };
    case "pip": {
      const radius = shot.slow?.radiusSq ?? 0;
      return { kind: "frost", ringAcross: radius > 0 ? 2 * radiusPx(radius) : null };
    }
    case "juno": {
      const blast = BLAST[Math.min(Math.max(level, 1), 3) - 1] ?? AFTER_M1_ART.junoBlast1;
      return { kind: "comet", from: GADGET.juno, blast, blastAcross: 2 * radiusPx(shot.splashSq) };
    }
    default:
      return null; // Mira and Sol never shoot (C5.6)
  }
}

/** Sol's beacon: how often it pulses, in ms of scene time at 1x. */
export const SOL_BEACON_MS = 2400;
/** The beacon ring's width: 2.5 tiles round Sol, not the boost's reach (4.5 to 6 tiles: a ring that size every 2.4 s
 *  would wash over a third of the map). The pad preview's gold ring shows the reach. */
export const BEACON_ACROSS = 2.5 * TILE_PX;
export function beaconAcross(cls: ClassStats, level: number): number | null {
  return (cls.levels.find((l) => l.level === level)?.buff ?? null) === null ? null : BEACON_ACROSS;
}

/** A ground ring's size: `across` wide, squashed to 4:3 like every ground ring's art (its catalogue note). */
export function groundRing(across: number): [number, number] {
  return [across, (across * 3) / 4];
}

/** The icicle overlay on a slowed alien: half as wide as the alien is drawn (its catalogue note: "scaled to each
 *  alien"; 64 px on a 128 px alien). */
export function frostSize(alienWidth: number): [number, number] {
  const w = Math.round(alienWidth / 2);
  return [w, w];
}

/** The Comet Burst aiming ring (D10.7 fx-comet-target, Phase 65f): its two frames swap every this many ms of scene
 *  time, so its dashes turn slowly (a gentle cue, never a flash). */
export const COMET_TARGET_SWAP_MS = 450;
export function cometTargetFrame(ms: number): 1 | 2 {
  return Math.floor(ms / COMET_TARGET_SWAP_MS) % 2 === 0 ? 1 : 2;
}

/** The aiming ring's size: its art is the ground ring already squashed to 4:3 on a square canvas, so the picture is
 *  the burst's width each way (the true radius on the ground) in both directions. */
export function cometTargetSize(radius: number): [number, number] {
  return [radius * 2, radius * 2];
}
