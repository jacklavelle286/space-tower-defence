// The Games page's rules (Stage MG, MG2): counts as plays draw them, the play size from the options, what stops a
// save, and the publisher's refusals in words.
import { describe, expect, it } from "vitest";
import { ApiError, type GameEntry } from "../api";
import { GAME_RULES, GAME_TOPICS } from "../testing/fakeApi";
import { deckIdFrom, deckTypes, entryProblems, newEntry, playSize, questionsFor, refusalWords, sameGames, yearShort } from "./gamesForm";

const topics = new Map(GAME_TOPICS.map((t) => [t.topicId, t]));
const [flashcards, alienMatch, rocket, wordLab] = GAME_RULES;

const ENTRY: GameEntry = {
  gameId: "flashcards",
  enabled: true,
  decks: [{ deckId: "adding", title: "Adding", schoolYears: [0, 1], topics: ["maths-add-within10", "maths-bonds-to10"] }],
  options: { deckSize: 10 },
  assets: {},
};

describe("gamesForm", () => {
  it("counts the questions a deck can draw for a year, of the game's types", () => {
    expect(questionsFor(topics, ["maths-add-within10", "maths-bonds-to10"], flashcards!.types, 1)).toBe(30);
    expect(questionsFor(topics, ["maths-add-within10", "maths-add-within10"], flashcards!.types, 0)).toBe(12); // once
    expect(questionsFor(topics, ["maths-add-within10"], rocket!.types, 0)).toBe(0); // no multiple choice in Rocket
    expect(deckTypes(wordLab!, {})).toEqual(["ARRANGE", "TYPED"]); // spell when no mode
    expect(deckTypes(wordLab!, { mode: "punctuate" })).toEqual(["PUNCTUATE"]); // MG7
    expect(deckTypes(flashcards!, { mode: "fix" })).toBe(flashcards!.types);
    // Alien Match (MG4): only the questions that fit a card count, not every multiple choice.
    expect(deckTypes(alienMatch!, {})).toEqual(["CARD_PAIR"]);
    expect(questionsFor(topics, ["maths-add-within10"], deckTypes(alienMatch!, {}), 0)).toBe(9);
  });

  it("sizes a play from the options, never asking for fewer than it starts with", () => {
    expect(playSize(flashcards!, { options: { deckSize: 8 } })).toEqual({ wanted: 8, minimum: 6 });
    expect(playSize(flashcards!, { options: {} })).toEqual({ wanted: 10, minimum: 6 });
    expect(playSize(rocket!, { options: { countdownSeconds: 30 } })).toEqual({ wanted: 60, minimum: 6 });
  });

  it("says what stops a save: no deck, a repeated deck, an option out of range, a thin deck of a game that is on", () => {
    expect(entryProblems(ENTRY, flashcards!, topics)).toEqual([]);
    expect(entryProblems(newEntry(flashcards!), flashcards!, topics)).toEqual(["Mission Flashcards: give it at least one deck."]);
    const bad: GameEntry = {
      ...ENTRY,
      decks: [...ENTRY.decks, { deckId: "adding", title: "Shapes", schoolYears: [0, 3], topics: ["maths-shape-name-2d"] }],
      options: { deckSize: 13 },
    };
    expect(entryProblems(bad, flashcards!, topics)).toEqual([
      "Mission Flashcards: two decks are called adding.",
      "Mission Flashcards: Cards in a deck must be 6 to 12.",
      "Mission Flashcards: “Shapes” has 4 questions for R; a play needs 6.",
      "Mission Flashcards: “Shapes” has 0 questions for Y3; a play needs 6.",
    ]);
    expect(entryProblems({ ...bad, enabled: false, options: {} }, flashcards!, topics)).toEqual(["Mission Flashcards: two decks are called adding."]);
  });

  it("starts a hand-made game off, with default options and no pictures", () => {
    expect(newEntry(rocket!)).toEqual({
      gameId: "rocket-countdown",
      enabled: false,
      decks: [],
      options: { countdownSeconds: 60, youngCountdownSeconds: 90 },
      assets: {},
    });
  });

  it("makes deck IDs and short year names", () => {
    expect(deckIdFrom("  Times tables: 2, 5 & 10! ")).toBe("times-tables-2-5-10");
    expect(deckIdFrom("x".repeat(50))).toHaveLength(40);
    expect([yearShort(0), yearShort(4)]).toEqual(["R", "Y4"]);
  });

  it("says why the publisher refused", () => {
    const refusal = (code: string) => new ApiError(409, "PUBLISH_REFUSED", [], { code, message: "m" });
    expect(refusalWords(refusal("BANK_NOT_READY"))).toMatch(/too few published questions/u);
    expect(refusalWords(refusal("LIVE_MOVED"))).toMatch(/someone else published/u);
    expect(refusalWords(refusal("SOMETHING_NEW"))).toBe("The publisher refused this draft.");
    expect(refusalWords(new ApiError(409, "DRAFT_CONFLICT"))).toBeNull();
    expect(sameGames([ENTRY], [{ ...ENTRY }])).toBe(true);
    expect(sameGames([ENTRY], [{ ...ENTRY, enabled: false }])).toBe(false);
  });
});
