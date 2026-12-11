// Where on the screen the remote points, from the camera's light spots (WR0; WR2 adds smoothing, roll and the
// sensor bar's position). The camera's picture runs the opposite way to the remote across (point right and the
// spots move left), but the same way up and down (owner, WR0, 2026-12-11: across followed the hand once mirrored, up
// and down was reversed when it was mirrored too).
import type { IrSpot } from "./protocol";

const CAMERA_W = 1024;
const CAMERA_H = 768;

/** The point between the two spots (or the one spot), in the camera's picture; null when it sees none. */
export function midpoint(spots: readonly IrSpot[]): IrSpot | null {
  const [a, b] = spots;
  if (a === undefined) return null;
  if (b === undefined) return a;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** Where the remote points as fractions of the screen, 0-1 from the left and from the top; null when it sees no spot. */
export function pointAt(spots: readonly IrSpot[]): { readonly x: number; readonly y: number } | null {
  const mid = midpoint(spots);
  if (mid === null) return null;
  return { x: 1 - mid.x / (CAMERA_W - 1), y: mid.y / (CAMERA_H - 1) };
}
