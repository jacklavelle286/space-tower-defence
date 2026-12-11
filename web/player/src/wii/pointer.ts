// Where on the screen the remote points (WR0, WR2; scope §4.2), from the camera's light spots: the sensor bar's two
// lights, seen by the camera in the remote's nose.
//
// The camera's picture runs the opposite way to the remote across (point right and the spots move left), but the same
// way up and down (owner, WR0, 2026-12-11). The midpoint of the two spots says where the remote points; the line
// between them says how far the remote is turned in the hand (its roll), which is taken out so the cursor still goes
// up when the hand goes up. With one spot out of view, the other is placed from the last pair seen.
//
// The whole screen is mapped onto the middle of the camera's view, REACH camera pixels across, as the Wii does: the
// camera sees about 33 degrees across and 23 up and down, and if the screen were mapped to the angles it covers from
// the sofa, pointing at the edge furthest from the bar would lose the bar. The bar sits above or below the screen
// (a Settings choice), so pointing at the bar puts the cursor just past that edge.
//
// The cursor is smoothed with a One Euro filter (Casiez, Roussel and Vogel, CHI 2012): heavy smoothing when the hand is
// still, so it does not shake, and little when it moves fast, so it does not lag.
import type { IrSpot } from "./protocol";

export const CAMERA_W = 1024;
export const CAMERA_H = 768;
/** Camera pixels across for the screen's whole width [ASSUMPTION, WR2: tuned on the television at the gate]. Up and
 *  down uses the same scale, so a move of the hand goes as far either way. */
export const REACH = 600;
/** The bar's gap from the screen's edge, as a share of the screen's height. */
export const BAR_GAP = 0.05;
/** No spot for this long: the remote points away, and the cursor goes (the highlight stays). */
export const HIDE_AFTER_MS = 250;

export type BarPlace = "below" | "above";

export interface ScreenSize {
  readonly width: number;
  readonly height: number;
}

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

/** The point between the two spots (or the one spot), in the camera's picture; null when it sees none. The WR0 test
 *  page's raw dot. */
export function midpoint(spots: readonly IrSpot[]): IrSpot | null {
  const [a, b] = spots;
  if (a === undefined) return null;
  if (b === undefined) return a;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** The WR0 test page's mapping: the whole picture to the whole screen, 0-1 from the left and from the top. */
export function pointAt(spots: readonly IrSpot[]): ScreenPoint | null {
  const mid = midpoint(spots);
  if (mid === null) return null;
  return { x: 1 - mid.x / (CAMERA_W - 1), y: mid.y / (CAMERA_H - 1) };
}

/** The midpoint of the bar's two lights in the camera's picture, and the roll (radians) the line between them shows. */
export interface Aim {
  readonly mid: IrSpot;
  readonly roll: number;
}

/** The last pair seen: the offset from the midpoint to the left-hand spot, to place the other when one goes. */
interface Pair {
  readonly mid: IrSpot;
  readonly half: IrSpot;
  readonly roll: number;
}

/** Reads the spots into an aim, remembering the last pair. */
export class AimReader {
  #pair: Pair | null = null;

  read(spots: readonly IrSpot[]): Aim | null {
    const [first, second] = spots;
    if (first === undefined) return null;
    if (second === undefined) {
      // One light: it is the left or the right one of the last pair, whichever puts the midpoint nearer the last.
      const pair = this.#pair;
      if (pair === null) return null;
      const asLeft = { x: first.x - pair.half.x, y: first.y - pair.half.y };
      const asRight = { x: first.x + pair.half.x, y: first.y + pair.half.y };
      const mid = distance(asLeft, pair.mid) <= distance(asRight, pair.mid) ? asLeft : asRight;
      this.#pair = { ...pair, mid };
      return { mid, roll: pair.roll };
    }
    // Two lights: left and right by the picture (a child does not hold the remote upside down).
    const [left, right] = first.x <= second.x ? [first, second] : [second, first];
    const mid = { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 };
    const roll = Math.atan2(right.y - left.y, right.x - left.x);
    this.#pair = { mid, half: { x: left.x - mid.x, y: left.y - mid.y }, roll };
    return { mid, roll };
  }

  reset(): void {
    this.#pair = null;
  }
}

const barY = (screen: ScreenSize, bar: BarPlace) => (bar === "below" ? screen.height * (1 + BAR_GAP) : -screen.height * BAR_GAP);

/** Where an aim points on a screen of this size, in pixels from its top left (may be off the screen). */
export function screenPoint(aim: Aim, screen: ScreenSize, bar: BarPlace): ScreenPoint {
  // The midpoint's offset from the picture's centre, with the roll taken out.
  const dx = aim.mid.x - (CAMERA_W - 1) / 2;
  const dy = aim.mid.y - (CAMERA_H - 1) / 2;
  const cos = Math.cos(-aim.roll);
  const sin = Math.sin(-aim.roll);
  const ux = dx * cos - dy * sin;
  const uy = dx * sin + dy * cos;
  const perPixel = REACH / screen.width; // camera pixels per screen pixel, both ways
  return { x: screen.width / 2 - ux / perPixel, y: barY(screen, bar) + uy / perPixel };
}

/** The spots the camera would see for the remote pointing at `point`: the inverse of `screenPoint`, for tests and the
 *  fake remote. `apart` is the distance between the two lights in the picture (about 370 a metre from the bar, WR0). */
export function spotsFor(point: ScreenPoint, screen: ScreenSize, bar: BarPlace, { apart = 200, roll = 0 } = {}): IrSpot[] {
  const perPixel = REACH / screen.width;
  const ux = (screen.width / 2 - point.x) * perPixel;
  const uy = (point.y - barY(screen, bar)) * perPixel;
  const cos = Math.cos(roll);
  const sin = Math.sin(roll);
  const mid = { x: (CAMERA_W - 1) / 2 + ux * cos - uy * sin, y: (CAMERA_H - 1) / 2 + ux * sin + uy * cos };
  const half = { x: (apart / 2) * cos, y: (apart / 2) * sin };
  return [
    { x: Math.round(mid.x - half.x), y: Math.round(mid.y - half.y) },
    { x: Math.round(mid.x + half.x), y: Math.round(mid.y + half.y) },
  ];
}

/** The One Euro filter's settings: the cut-off when still (Hz), how fast it opens with speed (per pixel a second),
 *  and the speed's own cut-off (Hz). Chosen against the WR0 recording (pointer.test.ts). */
export const SMOOTHING = { minCutoff: 0.8, beta: 0.01, speedCutoff: 1 } as const;

const alpha = (cutoff: number, dt: number) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));

/** One Euro filter on one axis. */
class OneEuro {
  #value: number | null = null;
  #speed = 0;

  next(value: number, dt: number): number {
    if (this.#value === null) {
      this.#value = value;
      return value;
    }
    // Reports can arrive in the same millisecond (WebHID hands over a few at once): no time has passed, so no move.
    if (dt <= 0) return this.#value;
    const speed = (value - this.#value) / dt;
    this.#speed += alpha(SMOOTHING.speedCutoff, dt) * (speed - this.#speed);
    const cutoff = SMOOTHING.minCutoff + SMOOTHING.beta * Math.abs(this.#speed);
    this.#value += alpha(cutoff, dt) * (value - this.#value);
    return this.#value;
  }

  reset(): void {
    this.#value = null;
    this.#speed = 0;
  }
}

/** The cursor: the spots of each report in, a steady screen point out, or null when the remote points away. */
export class Pointer {
  readonly #aims = new AimReader();
  readonly #x = new OneEuro();
  readonly #y = new OneEuro();
  #lastSeen = Number.NEGATIVE_INFINITY;
  #point: ScreenPoint | null = null;

  /** The latest report's spots; `now` in milliseconds. */
  feed(spots: readonly IrSpot[], now: number, screen: ScreenSize, bar: BarPlace): ScreenPoint | null {
    const aim = this.#aims.read(spots);
    if (aim === null) {
      if (now - this.#lastSeen > HIDE_AFTER_MS) this.reset();
      return this.#point;
    }
    const raw = screenPoint(aim, screen, bar);
    const dt = this.#point === null ? 0 : (now - this.#lastSeen) / 1000;
    this.#lastSeen = now;
    this.#point = { x: this.#x.next(raw.x, dt), y: this.#y.next(raw.y, dt) };
    return this.#point;
  }

  reset(): void {
    this.#aims.reset();
    this.#x.reset();
    this.#y.reset();
    this.#point = null;
  }
}

function distance(a: IrSpot, b: IrSpot): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
