// The deck: right leaves, wrong comes back later in this deck until its last try, unshowable cards are skipped.
import { describe, expect, it } from "vitest";
import type { PlayItem } from "../types";
import { answer, cleared, current, finished, newDeck, next } from "./deck";

function item(itemId: string, changes: Partial<PlayItem> = {}): PlayItem {
  return {
    itemId,
    subject: "maths",
    topicId: "maths-add-within10",
    activityId: `act-${itemId}`,
    activityVersion: "20261120T120000Z",
    status: "UNRESOLVED",
    attempts: [],
    withdrawn: false,
    clips: {},
    ...changes,
  };
}

const showAll = () => true;

describe("a flashcards deck", () => {
  it("takes a right card out and sends a wrong one to the back, until its last try", () => {
    let deck = newDeck([item("i-01"), item("i-02"), item("i-03")], showAll);
    expect([deck.size, current(deck)?.itemId]).toEqual([3, "i-01"]);

    deck = next(answer(deck, "a", false).deck); // i-01 missed: it comes back
    expect(deck.queue).toEqual(["i-02", "i-03", "i-01"]);
    deck = next(answer(deck, "b", true).deck); // i-02 right: out
    deck = next(answer(deck, "b", true).deck);
    expect([deck.queue, cleared(deck)]).toEqual([["i-01"], 2]);

    const second = answer(deck, "c", false); // the second try at i-01, wrong again: back once more
    expect(second.card.attempts.map((a) => a.n)).toEqual([1, 2]);
    deck = next(second.deck);
    expect(deck.queue).toEqual(["i-01"]);
    const last = answer(deck, "d", false); // the third: out of tries
    expect(last.card.status).toBe("FAILED");
    deck = next(last.deck);
    expect(finished(deck)).toBe(true);
    expect(deck.cards["i-01"]?.attempts.map((a) => a.answer)).toEqual(["a", "c", "d"]);
  });

  it("right on its second visit resolves the card, though it was missed first", () => {
    let deck = newDeck([item("i-01")], showAll);
    deck = next(answer(deck, "a", false).deck);
    const { card } = answer(deck, "b", true);
    expect([card.status, card.attempts.length]).toEqual(["SUCCEEDED", 2]);
  });

  it("skips cards it cannot show and cards already resolved", () => {
    const deck = newDeck(
      [item("i-01", { withdrawn: true }), item("i-02", { status: "SUCCEEDED" }), item("i-03"), item("i-04")],
      (i) => !i.withdrawn,
    );
    expect([deck.queue, deck.size]).toEqual([["i-03", "i-04"], 2]);
  });
});
