// A Mission Flashcards deck as the child works through it (scope-more-games.md §4, D5; MG3). Pure, so it is tested on
// its own. The cards are the play's items, in the order the server drew them. A right answer takes the card out of
// the deck; a wrong one sends it to the back, so it comes back later in this deck, until its last try
// (limits.json games.attemptsPerItem). A card that cannot be shown (withdrawn, or a type this player lacks) is skipped.
import { LIMITS } from "@scd/shared";
import type { ItemStatus, PlayItem } from "../types";

export const TRIES = LIMITS.games.attemptsPerItem;

export interface Card {
  readonly itemId: string;
  readonly attempts: readonly { n: number; answer: string; correct: boolean }[];
  readonly status: ItemStatus;
}

export interface Deck {
  readonly cards: Readonly<Record<string, Card>>;
  /** The cards still to show, the one shown now first. */
  readonly queue: readonly string[];
  /** The number of cards the deck started with (for "Card 3 of 10"). */
  readonly size: number;
}

/** A deck from the play's items: every unresolved card that can be shown, in the drawn order. */
export function newDeck(items: readonly PlayItem[], showable: (item: PlayItem) => boolean): Deck {
  const cards: Record<string, Card> = {};
  const queue: string[] = [];
  for (const item of items) {
    cards[item.itemId] = { itemId: item.itemId, attempts: item.attempts, status: item.status };
    if (item.status === "UNRESOLVED" && showable(item) && item.attempts.length < TRIES) queue.push(item.itemId);
  }
  return { cards, queue, size: queue.length };
}

export function current(deck: Deck): Card | null {
  const id = deck.queue[0];
  return id === undefined ? null : (deck.cards[id] ?? null);
}

/** How many cards have left the deck (right, or out of tries). */
export function cleared(deck: Deck): number {
  return deck.size - new Set(deck.queue).size;
}

/** The answer to the card shown now, judged by the browser: the card with its new try and status. */
export function answer(deck: Deck, given: string, correct: boolean): { deck: Deck; card: Card } {
  const shown = current(deck);
  if (shown === null) throw new Error("no card to answer");
  const attempts = [...shown.attempts, { n: shown.attempts.length + 1, answer: given, correct }];
  const status: ItemStatus = correct ? "SUCCEEDED" : attempts.length >= TRIES ? "FAILED" : "UNRESOLVED";
  const card: Card = { ...shown, attempts, status };
  return { deck: { ...deck, cards: { ...deck.cards, [card.itemId]: card } }, card };
}

/** On to the next card: a card still unresolved goes to the back of the deck (it comes back later), any other leaves. */
export function next(deck: Deck): Deck {
  const [id, ...rest] = deck.queue;
  if (id === undefined) return deck;
  const card = deck.cards[id];
  return { ...deck, queue: card !== undefined && card.status === "UNRESOLVED" ? [...rest, id] : rest };
}

export function finished(deck: Deck): boolean {
  return deck.queue.length === 0;
}
