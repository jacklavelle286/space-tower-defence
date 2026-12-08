// Alien Match's board (scope-more-games.md §4, D8; MG4): two cards per pair, a question card and its answer card,
// shuffled. Turning over two cards is a try. A question card with its own answer card makes the pair: the question is
// answered (its right answer goes to the server, which judges it again and counts it). Any other two stay face up
// until the next card is turned, then go back face down: a wrong turn-over is memory, not knowledge, so it is never
// sent. Tries are counted, never limited. Pure: the screen keeps the board in state.
import type { PlayItem } from "../types";

export type Side = "question" | "answer";

export interface MatchCard {
  /** `<itemId>:q` or `<itemId>:a`. */
  readonly cardId: string;
  readonly itemId: string;
  readonly side: Side;
}

export interface Board {
  readonly cards: readonly MatchCard[];
  /** Cards face up and not matched: none, one, or a miss of two (until the next card is turned). */
  readonly up: readonly string[];
  /** Items whose pair is made. */
  readonly matched: readonly string[];
  readonly tries: number;
}

export type TurnEvent = "none" | "first" | "pair" | "miss";

/** An item that can be a pair: its answer card's text from the server (`pair`), shown and not withdrawn. */
export function pairable(item: PlayItem): boolean {
  return !item.withdrawn && typeof item.pair === "string" && item.pair !== "" && (item.answerSpecification?.accepted?.length ?? 0) > 0;
}

/** The answer a made pair sends: the item's first accepted answer (what the answer card says, canonical). */
export function pairAnswer(item: PlayItem): string {
  return item.answerSpecification?.accepted?.[0] ?? "";
}

/** A small seeded shuffle (the deal is the same on a reload of the same play, different for every play). */
export function shuffled<T>(list: readonly T[], seed: string): T[] {
  let state = 2166136261;
  for (const ch of seed) state = Math.imul(state ^ ch.charCodeAt(0), 16777619) >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** The deal: two cards per item that can be a pair. An item already answered (a reload) starts matched. */
export function newBoard(items: readonly PlayItem[], seed: string): Board {
  const usable = items.filter(pairable);
  const cards = usable.flatMap((item): MatchCard[] => [
    { cardId: `${item.itemId}:q`, itemId: item.itemId, side: "question" },
    { cardId: `${item.itemId}:a`, itemId: item.itemId, side: "answer" },
  ]);
  return { cards: shuffled(cards, seed), up: [], matched: usable.filter((i) => i.status === "SUCCEEDED").map((i) => i.itemId), tries: 0 };
}

export const pairs = (board: Board): number => board.cards.length / 2;
export const done = (board: Board): boolean => board.matched.length === pairs(board);
export const isUp = (board: Board, card: MatchCard): boolean => board.up.includes(card.cardId) || board.matched.includes(card.itemId);

/** Turn over one card. */
export function turn(board: Board, cardId: string): { board: Board; event: TurnEvent; card: MatchCard | null } {
  const card = board.cards.find((c) => c.cardId === cardId) ?? null;
  if (card === null || isUp(board, card)) return { board, event: "none", card };
  if (board.up.length !== 1) return { board: { ...board, up: [cardId] }, event: "first", card }; // a miss turns back
  const first = board.cards.find((c) => c.cardId === board.up[0]);
  const tries = board.tries + 1;
  if (first !== undefined && first.itemId === card.itemId) {
    return { board: { ...board, up: [], matched: [...board.matched, card.itemId], tries }, event: "pair", card };
  }
  return { board: { ...board, up: [...board.up, cardId], tries }, event: "miss", card };
}
