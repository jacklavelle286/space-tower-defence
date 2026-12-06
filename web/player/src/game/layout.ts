// Where things go on the 1920 x 1056 logical canvas: 20 x 11 tiles of 96 px (C3.1), drawn top-down.
// The map part (tile mapping, route tiles, colony mood) lives in @scd/shared/map since Gate M (LD1), so the level
// editor draws the same tiles; this module adds the simulation's unit mapping, which only the battlefield needs.
import { UNITS_PER_TILE } from "@scd/game-core";
import { TILE_PX } from "@scd/shared/map";

export { CANVAS_HEIGHT, CANVAS_WIDTH, colonyArt, mapEnds, routeTiles, TILE_PX, tileToPx, type RouteTile } from "@scd/shared/map";

/** Pixel position of a simulation coordinate in units (60,000 per tile). */
export function unitsToPx(u: number): number {
  return TILE_PX / 2 + (u * TILE_PX) / UNITS_PER_TILE;
}

/** How long one pulse of the valid-target pad ring takes, in ms (D10.2: slow, never a flash). */
export const VALID_TARGET_PULSE_MS = 1200;

/** The valid-target pad's opacity at scene time `ms`: a gentle pulse between 0.7 and 1 (Phase 65a, D10.2). */
export function validTargetAlpha(ms: number): number {
  return 0.85 + 0.15 * Math.cos((2 * Math.PI * ms) / VALID_TARGET_PULSE_MS);
}
