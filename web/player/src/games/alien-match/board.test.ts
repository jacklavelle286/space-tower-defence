// Alien Match's board (MG4): a pair is a question card and its own answer card; any other two are a miss that stays
// up until the next card is turned; every two cards turned is a try; only items that can be a pair are dealt.
import { describe, expect, it } from "vitest";
import type { PlayItem } from "../types";
import { done, isUp, newBoard, pairAnswer, pairable, pairs, shuffled, turn } from "./board";

function item(itemId: string, pair: string | null, changes: Partial<PlayItem> = {}): PlayItem {
  return {
    itemId,
    subject: "maths",
    topicId: "maths-add-within10",
    activityId: `act-${itemId}`,
    activityVersion: "v1",
    status: "UNRESOLVED",
    attempts: [],
    withdrawn: false,
    clips: {},
    prompt: { text: `Question ${itemId}` },
    answerSpecification: { accepted: ["b"] },
    pair,
    ...changes,
  };
}

const ITEMS = [item("i-01", "5"), item("i-02", "8"), item("i-03", "7")];

describe("Alien Match board", () => {
  it("deals two cards per item that can be a pair, shuffled the same way for the same play", () => {
    const board = newBoard([...ITEMS, item("i-04", null), item("i-05", "9", { withdrawn: true })], "play-1");
    expect(pairs(board)).toBe(3);
    expect(board.cards.map((c) => c.cardId).sort()).toEqual(["i-01:a", "i-01:q", "i-02:a", "i-02:q", "i-03:a", "i-03:q"]);
    expect(newBoard(ITEMS, "play-1").cards).toEqual(board.cards);
    expect(shuffled([1, 2, 3, 4, 5, 6, 7, 8], "a")).not.toEqual(shuffled([1, 2, 3, 4, 5, 6, 7, 8], "b"));
    expect(pairable(item("i-09", ""))).toBe(false);
    expect(pairAnswer(ITEMS[0]!)).toBe("b");
  });

  it("makes a pair from a question and its own answer, and counts the try", () => {
    let board = newBoard(ITEMS, "play-1");
    let result = turn(board, "i-02:q");
    expect(result.event).toBe("first");
    board = result.board;
    expect(turn(board, "i-02:q").event).toBe("none"); // already up
    result = turn(board, "i-02:a");
    expect(result.event).toBe("pair");
    expect(result.board.matched).toEqual(["i-02"]);
    expect(result.board.up).toEqual([]);
    expect(result.board.tries).toBe(1);
    expect(turn(result.board, "i-02:a").event).toBe("none"); // a matched card stays up
  });

  it("leaves a miss up until the next card, which turns it back and is the next try's first card", () => {
    let board = turn(newBoard(ITEMS, "play-1"), "i-01:q").board;
    const miss = turn(board, "i-03:a");
    expect(miss.event).toBe("miss");
    board = miss.board;
    expect(board.up).toEqual(["i-01:q", "i-03:a"]);
    expect(board.tries).toBe(1);
    const next = turn(board, "i-01:a");
    expect(next.event).toBe("first");
    expect(next.board.up).toEqual(["i-01:a"]);
    const card = board.cards.find((c) => c.cardId === "i-01:q")!;
    expect(isUp(next.board, card)).toBe(false); // turned back
  });

  it("is done when every pair is found, and a reloaded play starts with its answered items matched", () => {
    let board = newBoard(ITEMS, "play-1");
    for (const id of ["i-01", "i-02", "i-03"]) {
      board = turn(turn(board, `${id}:q`).board, `${id}:a`).board;
    }
    expect(done(board)).toBe(true);
    expect(board.tries).toBe(3);
    const reloaded = newBoard([item("i-01", "5", { status: "SUCCEEDED" }), ITEMS[1]!], "play-1");
    expect(reloaded.matched).toEqual(["i-01"]);
    expect(done(reloaded)).toBe(false);
  });
});
