// A made astronaut's art for one level, made in the browser (Stage AS, AS1; ADR-0059): one drawing of the Astronaut
// kind (R39's sanitised SVG) becomes the game's idle loop and action (4 frames each, the shared animator's astronaut
// motions), shrunk about the feet when a pose would leave the canvas, each rendered to a 256 x 256 PNG as the alien
// maker's walk is. Level 1's drawing also makes the two shop cards (head and shoulders, and the flat locked shape).
// No extra drawing calls.
import { ACTION, animateAstronaut, astronautCard, astronautFit, astronautParts, IDLE, lockedCard, neutraliseAstronaut } from "@scd/shared/animator";
import { browserWalkTools, WalkError, type WalkTools } from "../aliens/walk";

export interface LevelArt {
  /** The looped idle, 4 frames. */
  readonly idle: readonly Blob[];
  /** The action played once per shot, slow, blast, shield or boost: 4 frames. */
  readonly action: readonly Blob[];
  /** How much the drawing was shrunk so every pose fits (1: as drawn). */
  readonly fit: number;
  /** The parts that move on their own; none means the whole astronaut breathes and squashes (the fallback). */
  readonly parts: readonly string[];
}

export interface Cards {
  readonly card: Blob;
  readonly locked: Blob;
}

/** The idle and action frames from one level's drawing. */
export async function makeLevelArt(svg: string, tools: WalkTools = browserWalkTools): Promise<LevelArt> {
  const neutral = neutraliseAstronaut(svg);
  const rows = await tools.outline(neutral);
  if (rows.length === 0) throw new WalkError("The drawing is empty.");
  const fit = astronautFit(rows);
  const idle: Blob[] = [];
  for (const frame of animateAstronaut(neutral, IDLE, undefined, fit)) idle.push(await tools.render(frame));
  const action: Blob[] = [];
  for (const frame of animateAstronaut(neutral, ACTION, undefined, fit)) action.push(await tools.render(frame));
  return { idle, action, fit, parts: astronautParts(neutral) };
}

/** The shop card and its locked card from level 1's drawing. */
export async function makeCards(svg: string, tools: WalkTools = browserWalkTools): Promise<Cards> {
  const card = astronautCard(neutraliseAstronaut(svg));
  return { card: await tools.render(card), locked: await tools.render(lockedCard(card)) };
}

/** How the frames move, in words for the operator. */
export function motionText(parts: readonly string[]): string {
  if (parts.length === 0) return "The whole astronaut breathes and squashes (the drawing names no moving parts).";
  const words: Record<string, string> = { "arm-front": "the front arm swings", head: "the head glances", "lens-glow": "the gadget glows" };
  return `The astronaut breathes and squashes; ${parts.map((p) => words[p] ?? p).join(", ")}.`;
}
