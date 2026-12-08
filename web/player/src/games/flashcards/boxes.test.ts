// The box rules against the shared fixture (contracts/fixtures/flashcards/boxes.json), the same cases
// api/tests/unit/test_plays.py runs against the server's card_updates.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BOX_DAYS, dueAt, nextBox, rightFirstTime } from "./boxes";

interface Case {
  name: string;
  box: number | null;
  attempts: boolean[];
  status: string;
  expect: { box: number; dueAt: string };
}

const REPO = join(import.meta.dirname, "..", "..", "..", "..", "..");
const fixture = JSON.parse(readFileSync(join(REPO, "contracts/fixtures/flashcards/boxes.json"), "utf8")) as { now: string; cases: Case[] };

describe("flashcard boxes", () => {
  for (const c of fixture.cases) {
    it(c.name, () => {
      const attempts = c.attempts.map((correct) => ({ correct }));
      const box = nextBox(c.box, rightFirstTime(c.status, attempts));
      expect({ box, dueAt: dueAt(box, new Date(fixture.now)) }).toEqual(c.expect);
    });
  }

  it("uses the limits' days", () => {
    expect(BOX_DAYS).toEqual([0, 1, 3]);
  });
});
