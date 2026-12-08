// Word Lab, spell it (scope-more-games.md §4, D6; MG6): an ARRANGE LETTERS question played by catching letter aliens.
// Each alien carries one of the question's tiles (a letter, or a sound such as "sh" or "ai", and the extra ones that
// are not in the word); catching them in order fills the word's spaces. The answer is the ARRANGE LETTERS answer of
// the tiles caught (C20.1: their values joined, so either "o" of "moon" will do), judged as the panel's would be.
import type { ArrangeActivity, PanelActivity } from "@scd/shared/learning";

export type LetterTile = ArrangeActivity["tiles"][number];

/** A question Word Lab plays as catching: ARRANGE LETTERS in one part. Any other is shown in the learning panel. */
export function isSpelling(activity: PanelActivity | null): activity is ArrangeActivity {
  return activity !== null && activity.interactionType === "ARRANGE" && activity.mode === "LETTERS" && activity.additionalStep === undefined;
}

export interface Catch {
  /** The tiles caught, in order (their IDs). */
  readonly caught: readonly string[];
}

export const NOTHING_CAUGHT: Catch = { caught: [] };

/** The tiles still floating, in the question's order. */
export function floating(tiles: readonly LetterTile[], state: Catch): LetterTile[] {
  return tiles.filter((tile) => !state.caught.includes(tile.id));
}

/** Catch a tile: it fills the next space. Nothing happens to a tile already caught, or when the spaces are full. */
export function catchTile(state: Catch, tileId: string, slots: number): Catch {
  if (state.caught.includes(tileId) || state.caught.length >= slots) return state;
  return { caught: [...state.caught, tileId] };
}

/** Let go of the last tile caught: it floats again. */
export function letGo(state: Catch): Catch {
  return { caught: state.caught.slice(0, -1) };
}

export function full(state: Catch, slots: number): boolean {
  return state.caught.length >= slots;
}

/** The ARRANGE LETTERS answer of the tiles caught: their values, in order, joined (canonical.ts `arrange`). */
export function answerOf(tiles: readonly LetterTile[], state: Catch): string {
  return state.caught.map((id) => tiles.find((tile) => tile.id === id)?.value ?? "").join("");
}

/** The floating tile a letter key catches: the first one whose value is that one letter (case ignored); a tile of two
 * letters ("sh") is caught by its button only. */
export function tileForKey(tiles: readonly LetterTile[], state: Catch, key: string): LetterTile | null {
  if (key.length !== 1) return null;
  const letter = key.toLowerCase();
  return floating(tiles, state).find((tile) => tile.value.toLowerCase() === letter) ?? null;
}
