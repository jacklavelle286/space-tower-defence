// Word Lab's catching (MG6): the tiles caught in order are the ARRANGE LETTERS answer, judged as the panel's answer is.
import { canonicalise, type AnswerSpec } from "@scd/shared";
import type { ArrangeActivity, PanelActivity } from "@scd/shared/learning";
import { describe, expect, it } from "vitest";
import { answerOf, catchTile, floating, full, isSpelling, letGo, NOTHING_CAUGHT, tileForKey, type LetterTile } from "./spell";

const tile = (id: string, value: string): LetterTile => ({ id, value, text: value });
const FISH = [tile("t1", "f"), tile("t2", "i"), tile("t3", "sh"), tile("t4", "s")];
const MOON = [tile("t1", "m"), tile("t2", "o"), tile("t3", "o"), tile("t4", "n")];

describe("Word Lab catching", () => {
  it("fills the spaces in the order caught, and lets the last one go", () => {
    let state = catchTile(NOTHING_CAUGHT, "t1", 3);
    state = catchTile(state, "t3", 3);
    expect(answerOf(FISH, state)).toBe("fsh");
    expect(floating(FISH, state).map((t) => t.id)).toEqual(["t2", "t4"]);
    state = letGo(state);
    state = catchTile(catchTile(state, "t2", 3), "t3", 3);
    expect(answerOf(FISH, state)).toBe("fish");
    expect(full(state, 3)).toBe(true);
    expect(catchTile(state, "t4", 3)).toBe(state); // the spaces are full
    expect(catchTile(NOTHING_CAUGHT, "t1", 3)).toEqual(catchTile(catchTile(NOTHING_CAUGHT, "t1", 3), "t1", 3)); // caught once
  });

  it("gives the same answer as the panel's ARRANGE LETTERS answer (C20.1): either o of moon will do", () => {
    const spec: AnswerSpec = { interactionType: "ARRANGE", mode: "LETTERS", slots: 4, tiles: MOON.map(({ id, value }) => ({ id, value })) };
    for (const order of [["t1", "t2", "t3", "t4"], ["t1", "t3", "t2", "t4"]]) {
      const state = order.reduce((s, id) => catchTile(s, id, 4), NOTHING_CAUGHT);
      const canonical = canonicalise(spec, order);
      expect(canonical).toEqual({ ok: true, answer: "moon" });
      expect(answerOf(MOON, state)).toBe("moon");
    }
  });

  it("catches a one-letter tile by its key; a sound of two letters only by its button", () => {
    expect(tileForKey(FISH, NOTHING_CAUGHT, "F")?.id).toBe("t1");
    expect(tileForKey(FISH, NOTHING_CAUGHT, "s")?.id).toBe("t4"); // the single "s", never "sh"
    expect(tileForKey(FISH, NOTHING_CAUGHT, "h")).toBeNull();
    expect(tileForKey(FISH, NOTHING_CAUGHT, "Enter")).toBeNull();
    const once = catchTile(NOTHING_CAUGHT, "t2", 4);
    expect(tileForKey(MOON, once, "o")?.id).toBe("t3"); // the other o
  });

  it("plays only ARRANGE LETTERS in one part as catching", () => {
    const base = { slotId: "i-01", prompt: "Build the word.", accepted: ["cat"], audioRequired: false, reward: { credits: 0 } };
    const letters: ArrangeActivity = { ...base, interactionType: "ARRANGE", mode: "LETTERS", tiles: FISH, slots: 3 };
    expect(isSpelling(letters)).toBe(true);
    expect(isSpelling({ ...letters, mode: "SEQUENCE" })).toBe(false);
    expect(isSpelling({ ...base, interactionType: "TYPED", mode: "WORD", maxLength: 8, caseSensitive: false } as PanelActivity)).toBe(false);
    expect(isSpelling(null)).toBe(false);
  });
});
