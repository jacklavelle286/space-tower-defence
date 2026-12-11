// Moving the highlight by direction (WR1): from the highlighted control's box, the nearest control whose centre lies
// that way. Nearness is the gap along the direction plus twice the sideways offset, so a control straight ahead wins
// over a closer one off to the side (the usual rule for TV menus). Pure: boxes in, an index out.
import type { Direction } from "./controls";

export interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Sideways offset counts this many times the gap ahead. */
const SIDEWAYS_WEIGHT = 2;

/** The index in `boxes` to move to from `from` in `direction`, or -1 when there is none that way. */
export function nearestInDirection(from: Box, boxes: readonly Box[], direction: Direction): number {
  let best = -1;
  let bestScore = Number.POSITIVE_INFINITY;
  const f = edges(from);
  boxes.forEach((box, index) => {
    const b = edges(box);
    const score = scoreOf(f, b, direction);
    if (score < bestScore) {
      best = index;
      bestScore = score;
    }
  });
  return best;
}

interface Edges {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly cx: number;
  readonly cy: number;
}

function edges(box: Box): Edges {
  return {
    left: box.left,
    right: box.left + box.width,
    top: box.top,
    bottom: box.top + box.height,
    cx: box.left + box.width / 2,
    cy: box.top + box.height / 2,
  };
}

/** Infinity when `to` is not that way. */
function scoreOf(from: Edges, to: Edges, direction: Direction): number {
  const horizontal = direction === "left" || direction === "right";
  // Its centre must be past the highlighted control's centre, and its far edge past the near one (not overlapping).
  const ahead =
    direction === "right" ? to.cx > from.cx && to.right > from.right
    : direction === "left" ? to.cx < from.cx && to.left < from.left
    : direction === "down" ? to.cy > from.cy && to.bottom > from.bottom
    : to.cy < from.cy && to.top < from.top;
  if (!ahead) return Number.POSITIVE_INFINITY;
  const gap =
    direction === "right" ? Math.max(0, to.left - from.right)
    : direction === "left" ? Math.max(0, from.left - to.right)
    : direction === "down" ? Math.max(0, to.top - from.bottom)
    : Math.max(0, from.top - to.bottom);
  // Sideways: nothing when the two overlap across the direction, else the distance between their nearer edges.
  const sideways = horizontal ? apart(from.top, from.bottom, to.top, to.bottom) : apart(from.left, from.right, to.left, to.right);
  // Ties (a row of buttons under a wide one) go to the nearest centre.
  return gap + SIDEWAYS_WEIGHT * sideways + Math.hypot(to.cx - from.cx, to.cy - from.cy) / 1000;
}

function apart(a1: number, a2: number, b1: number, b2: number): number {
  if (b2 < a1) return a1 - b2;
  if (b1 > a2) return b1 - a2;
  return 0;
}
