// The astronaut motions (Stage AS, AS1; ADR-0059): an astronaut drawn once per level becomes the game's two animations
// for that level, as the six hand-drawn astronauts have them (STYLE §11, `nova-l1-idle-01..04`, `nova-l1-attack-01..04`):
//   IDLE    4 frames, looped: a slow breath (a squash and stretch about the feet) and a glance inside the helmet;
//   ACTION  4 frames, played once per shot, slow, blast, shield or boost: a squash, the front arm swinging up and back,
//           a glance, and the gadget's glow swelling and fading.
// The numbers are Nova level 1's, read from her hand-drawn frames. A drawing moves its parts when it names them with
// STYLE §9's ids: `arm-front` turns about its shoulder (the first point of its first path, as an antenna turns about its
// root), `head` drifts inside the helmet, and a `lens-glow` circle grows. A drawing that names none still breathes and
// squashes as a whole. Nova squashes her body above her boots; a made drawing squashes as a whole about its feet, so the
// boots move by under a pixel.
//
// The shop cards are made from the level-1 drawing too: the card is the head and shoulders, enlarged so the helmet is
// the size of the six cards' helmets; the locked card is its outline as one flat night-blue shape with a plum rim, as
// the six locked cards are drawn (STYLE, `nova-card-locked.svg`).
import { BASE, fitScale, fmt, groupTag, rootAfter, withTransform, type Pose, type Row } from "./animator";

export interface AstronautPose {
  /** Squash and stretch about the feet: [x, y]. */
  readonly scale: readonly [number, number];
  /** Turn of `arm-front` about its shoulder, degrees (negative lifts the gadget). */
  readonly arm: number;
  /** Drift of `head` inside the helmet, px. */
  readonly head: readonly [number, number];
  /** The `lens-glow` circle's radius times this, and its opacity. */
  readonly glow: readonly [number, number];
}

/** Nova level 1's idle (nova-l1-idle-01..04). */
export const IDLE: readonly AstronautPose[] = [
  { scale: [1, 1], arm: 0, head: [0, 0], glow: [1, 0.6] },
  { scale: [1.015, 0.972], arm: 0, head: [0, 0], glow: [1, 0.6] },
  { scale: [1, 1], arm: 0, head: [0, 0], glow: [1, 0.6] },
  { scale: [0.994, 1.012], arm: 0, head: [3, -1], glow: [1, 0.6] },
];

/** Nova level 1's attack (nova-l1-attack-01..04): her glow's radius goes 12, 22, 16, 12. */
export const ACTION: readonly AstronautPose[] = [
  { scale: [1.008, 0.985], arm: -10, head: [0, 0], glow: [1, 0.6] },
  { scale: [0.996, 1.008], arm: -4, head: [2, -1], glow: [22 / 12, 0.55] },
  { scale: [0.99, 1.02], arm: -6, head: [1, -2], glow: [16 / 12, 0.4] },
  { scale: [1.006, 0.99], arm: -3, head: [0, 0], glow: [1, 0.55] },
];

/** The parts the astronaut motions move, besides the whole drawing. */
const PARTS = ["arm-front", "head"] as const;

/** The drawing with its own pose removed: the top group's, the arm's and the head's transforms cleared (a hand-drawn
 *  frame carries its pose; the gadget's own turn is part of the drawing and stays). */
export function neutraliseAstronaut(svg: string): string {
  let out = svg;
  const top = /<svg\b[^>]*>(?:\s|<!--[\s\S]*?-->|<defs>[\s\S]*?<\/defs>)*(<g\b[^>]*>)/u.exec(out);
  if (top?.[1] !== undefined) {
    const at = out.indexOf(top[1], top.index);
    out = out.slice(0, at) + withTransform(top[1], null) + out.slice(at + top[1].length);
  }
  for (const id of PARTS) {
    const g = groupTag(out, id);
    if (g !== null) out = out.slice(0, g.start) + withTransform(g.tag, null) + out.slice(g.end);
  }
  return out;
}

/** Which parts of a drawing move on their own (the rest of the motion happens through the whole drawing). */
export function astronautParts(svg: string): string[] {
  return [...PARTS.filter((id) => groupTag(svg, id) !== null), ...(/\bid="lens-glow"/u.test(svg) ? ["lens-glow"] : [])];
}

/** The poses as the alien animator's, for `fitScale` (a squash only: no lean). */
const asPoses = (poses: readonly AstronautPose[]): Pose[] => poses.map((p) => ({ skewX: 0, scale: p.scale, antenna: 0, face: [0, 0] }));

/** The largest scale (at most 1) about the feet at which every idle and action frame stays inside the canvas. */
export function astronautFit(outline: readonly Row[]): number {
  return fitScale(outline, asPoses([...IDLE, ...ACTION]));
}

/** The `lens-glow` element with its radius times `k` and its opacity set. */
function glowing(svg: string, [k, opacity]: readonly [number, number]): string {
  return svg.replace(/<(circle|ellipse)\b[^>]*\bid="lens-glow"[^>]*>/u, (tag) =>
    tag
      .replace(/\b(r|rx|ry)="(-?[\d.]+)"/gu, (_m, name: string, value: string) => `${name}="${fmt(Number(value) * k)}"`)
      .replace(/\sopacity="[^"]*"/u, "")
      .replace(/^<(circle|ellipse)\b/u, (open) => `${open} opacity="${fmt(opacity)}"`),
  );
}

/** One frame: the drawing in `pose`, shrunk about the feet by `fit` (1: as drawn). */
export function astronautFrame(svg: string, pose: AstronautPose, base: readonly [number, number] = BASE, fit = 1): string {
  const open = /<svg\b[^>]*>/u.exec(svg);
  const close = svg.lastIndexOf("</svg>");
  if (open === null || close === -1) throw new Error("animator: not an SVG");
  let inner = svg.slice(open.index + open[0].length, close);
  const arm = groupTag(inner, "arm-front");
  const shoulder = arm === null ? null : rootAfter(inner, arm.end);
  if (arm !== null && shoulder !== null && pose.arm !== 0) {
    inner = inner.slice(0, arm.start) + withTransform(arm.tag, `rotate(${fmt(pose.arm)} ${fmt(shoulder[0])} ${fmt(shoulder[1])})`) + inner.slice(arm.end);
  }
  const head = groupTag(inner, "head");
  if (head !== null && (pose.head[0] !== 0 || pose.head[1] !== 0)) {
    inner = inner.slice(0, head.start) + withTransform(head.tag, `translate(${fmt(pose.head[0])} ${fmt(pose.head[1])})`) + inner.slice(head.end);
  }
  inner = glowing(inner, pose.glow);
  const [bx, by] = base;
  const body = `translate(${fmt(bx)} ${fmt(by)}) scale(${fmt(pose.scale[0] * fit)} ${fmt(pose.scale[1] * fit)}) translate(${fmt(-bx)} ${fmt(-by)})`;
  return `${svg.slice(0, open.index + open[0].length)}<g id="anim-pose" transform="${body}">${inner}</g>${svg.slice(close)}`;
}

/** Every frame of a motion from one drawing (neutralised first), shrunk by `fit` (see astronautFit). */
export function animateAstronaut(svg: string, poses: readonly AstronautPose[], base: readonly [number, number] = BASE, fit = 1): string[] {
  const neutral = neutraliseAstronaut(svg);
  return poses.map((pose) => astronautFrame(neutral, pose, base, fit));
}

/** Where the kind asks for the helmet (STYLE §6: centre (126, 94), radius 50), and where the six cards have theirs
 *  (`nova-card.svg`: centre (128, 100), radius 82). */
export const DRAWING_HELMET = { cx: 126, cy: 94, r: 50 } as const;
export const CARD_HELMET = { cx: 128, cy: 100, r: 82 } as const;

/**
 * Where a drawing's helmet is: its `glass` circle (STYLE §9) when it has one that no group moves and that is a
 * helmet's size, else where the kind asks for it. A drawing that puts its helmet elsewhere and does not name it gets a
 * card cropped in the wrong place: the operator sees the card before saving it, and can draw again.
 */
export function helmetOf(svg: string): { cx: number; cy: number; r: number } {
  const glass = /<circle\b[^>]*\bid="glass"[^>]*>/u.exec(svg);
  if (glass === null || /<g\b[^>]*\btransform=/u.test(svg.slice(0, glass.index))) return DRAWING_HELMET;
  const read = (name: string): number => Number(new RegExp(`\\b${name}="(-?[\\d.]+)"`, "u").exec(glass[0])?.[1] ?? Number.NaN);
  const [cx, cy, r] = [read("cx"), read("cy"), read("r")];
  return [cx, cy, r].every(Number.isFinite) && r >= 25 && r <= 90 ? { cx, cy, r } : DRAWING_HELMET;
}

/** The shop card from a level-1 drawing: its head and shoulders, the helmet enlarged to the cards' helmet (the rest
 *  falls off the canvas). */
export function astronautCard(svg: string): string {
  const open = /<svg\b[^>]*>/u.exec(svg);
  const close = svg.lastIndexOf("</svg>");
  if (open === null || close === -1) throw new Error("animator: not an SVG");
  const helmet = helmetOf(svg);
  const k = CARD_HELMET.r / helmet.r;
  const move = `translate(${fmt(CARD_HELMET.cx)} ${fmt(CARD_HELMET.cy)}) scale(${fmt(k)}) translate(${fmt(-helmet.cx)} ${fmt(-helmet.cy)})`;
  return `${svg.slice(0, open.index + open[0].length)}<g id="card-crop" transform="${move}">${svg.slice(open.index + open[0].length, close)}</g>${svg.slice(close)}`;
}

/** The locked colours of the six locked cards: a flat night-blue shape with a 4 px plum rim. */
export const LOCKED = { fill: "#23295E", rim: "#2A1E3D", rimPx: 4 } as const;

/** The locked card from a card: every part that is not see-through becomes one flat night-blue shape (glass counts as
 *  solid), grown by a plum rim. An SVG filter, so the same renderer that makes the frames makes it. */
export function lockedCard(cardSvg: string): string {
  const open = /<svg\b[^>]*>/u.exec(cardSvg);
  const close = cardSvg.lastIndexOf("</svg>");
  if (open === null || close === -1) throw new Error("animator: not an SVG");
  const filter =
    `<defs><filter id="scd-locked" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">` +
    `<feComponentTransfer in="SourceAlpha" result="solid"><feFuncA type="discrete" tableValues="0 1 1 1 1 1 1 1"/></feComponentTransfer>` +
    `<feMorphology in="solid" operator="dilate" radius="${LOCKED.rimPx}" result="grown"/>` +
    `<feFlood flood-color="${LOCKED.rim}"/><feComposite in2="grown" operator="in" result="rim"/>` +
    `<feFlood flood-color="${LOCKED.fill}"/><feComposite in2="solid" operator="in" result="shape"/>` +
    `<feMerge><feMergeNode in="rim"/><feMergeNode in="shape"/></feMerge></filter></defs>`;
  return `${cardSvg.slice(0, open.index + open[0].length)}${filter}<g id="locked" filter="url(#scd-locked)">${cardSvg.slice(open.index + open[0].length, close)}</g>${cardSvg.slice(close)}`;
}
