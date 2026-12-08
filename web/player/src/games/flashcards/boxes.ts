// Mission Flashcards' three boxes (scope-more-games.md D5; MG3), the browser's copy of api/shared/plays.py
// card_updates. Both read the same cases (contracts/fixtures/flashcards/boxes.json). The server's answer is the one
// stored; the browser uses these to tell the child at once where a card is going.
import { LIMITS } from "@scd/shared";

/** When a card in box 1, 2, 3 is next due, in days (limits.json games.flashcardBoxDays). */
export const BOX_DAYS: readonly number[] = LIMITS.games.flashcardBoxDays;
export const LAST_BOX = BOX_DAYS.length;

/** Right at the first try (and so resolved SUCCEEDED): only that moves a card up. */
export function rightFirstTime(status: string, attempts: readonly { correct: boolean }[]): boolean {
  return status === "SUCCEEDED" && attempts[0]?.correct === true;
}

/** The box a card goes to: up one (at most the last) when right first time, else box 1. A card never seen is in box 1. */
export function nextBox(box: number | null | undefined, up: boolean): number {
  return up ? Math.min((box ?? 1) + 1, LAST_BOX) : 1;
}

/** When a card in `box` is next due, from `now` (ISO, whole seconds, Z as the server writes it). */
export function dueAt(box: number, now: Date): string {
  const days = BOX_DAYS[box - 1] ?? 0;
  return new Date(now.getTime() + days * 86_400_000).toISOString().replace(/\.\d{3}Z$/u, "Z");
}
