// Where Colony Run's camera looks (PG2; two players PG4, scope-platform-game.md §3.3): one astronaut is followed a
// little ahead of where it faces; two share the screen, the camera on the point between them, zooming out as they spread
// apart until both fit (up to MAX_ROWS tall), and back in as they come together. Plain arithmetic in tiles, so it is
// tested without a browser; the scene eases towards it.
import { HERO_H, HERO_W, type Hero } from "./hero";

/** How many tiles tall the view is with one astronaut, whatever the window's size (as the feel check). */
export const VIEW_ROWS = 11;
/** The most the camera zooms out for two (tiles tall) [ASSUMPTION: to tune on the TV]. With SPREAD (world.ts) at 18,
 *  both fit across a 16:9 screen with room either side. */
export const MAX_ROWS = 15;
/** Room kept round the two astronauts, across and up and down (tiles). */
const ROOM_X = 3;
const ROOM_Y = 2.5;
/** One astronaut is followed this far ahead of where it faces (tiles). */
const LEAD = 1.5;

export interface Framing {
  /** The middle of the view, in tiles. */
  readonly x: number;
  readonly y: number;
  /** How many tiles tall the view is. */
  readonly rows: number;
}

/** Where the camera should be for these astronauts on a screen `aspect` (width over height) wide. */
export function framing(heroes: readonly Hero[], aspect: number): Framing {
  const mids = heroes.map((h) => ({ x: h.x + HERO_W / 2, y: h.y + HERO_H / 2 }));
  const first = heroes[0];
  if (first === undefined || mids.length === 0) return { x: 0, y: 0, rows: VIEW_ROWS };
  if (mids.length === 1) {
    const m = mids[0]!;
    return { x: m.x + first.facing * LEAD, y: m.y - 1, rows: VIEW_ROWS };
  }
  const xs = mids.map((m) => m.x);
  const ys = mids.map((m) => m.y);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);
  const wide = (right - left + 2 * ROOM_X) / Math.max(0.5, aspect);
  const tall = bottom - top + 2 * ROOM_Y;
  const rows = Math.min(MAX_ROWS, Math.max(VIEW_ROWS, wide, tall));
  return { x: (left + right) / 2, y: (top + bottom) / 2 - 1, rows };
}
