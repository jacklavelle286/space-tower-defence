// @vitest-environment jsdom
import type { Progress } from "@scd/shared";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { PlayerApi } from "../api/playerApi";
import { badgeShelf, earnedFirst, MyProgress, SUBJECT_ICONS, subjectTotals } from "./MyProgress";

afterEach(cleanup);

const PROGRESS: Progress = {
  summaries: [
    { subject: "maths", topicId: "maths-count-objects-to10", completed: 5, succeeded: 4, failed: 1, lastResolvedAt: "2026-11-17T09:00:00Z" },
    { subject: "maths", topicId: "maths-count-subitise-to5", completed: 2, succeeded: 2, failed: 0, lastResolvedAt: "2026-11-17T09:00:00Z" },
    { subject: "phonics", topicId: "phonics-gpc-consonant-digraphs", completed: 1, succeeded: 1, failed: 0, lastResolvedAt: "2026-11-17T09:00:00Z" },
  ],
  planets: { "luna-1": { bestCompletedWave: 2 } },
  badges: {},
};

function api(progress: Progress | null): Pick<PlayerApi, "getProgress" | "getPlanets"> {
  return {
    getProgress: async () => (progress === null ? { kind: "network", reason: "failed" } : { kind: "ok", status: 200, body: progress }),
    getPlanets: async () => ({ kind: "ok", status: 200, body: { ageBand: 5, planets: [{ planetId: "luna-1", name: "Moonbeam Colony", unlocked: true, waveSets: [] }] } }),
  } as Pick<PlayerApi, "getProgress" | "getPlanets">;
}

describe("MyProgress (Phase 43, D4 P12)", () => {
  it("shows a card per game played, and says every game counts on the subject cards (MG3)", async () => {
    const games = [{ gameId: "flashcards", plays: 2, bestScore: 7, lastPlayedAt: "2026-12-08T10:00:00Z" }];
    render(<MyProgress api={api({ ...PROGRESS, games })} onBack={() => {}} />);
    expect(await screen.findByRole("heading", { name: "Games" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Mission Flashcards" })).toBeTruthy();
    expect(screen.getByText("Played 2 times · Best: 7 right")).toBeTruthy();
    expect(screen.getByText(/Every question you answer in a game counts on the subject cards/u)).toBeTruthy();
  });

  it("shows no games section before a game is played, or from a server before MG3", async () => {
    render(<MyProgress api={api(PROGRESS)} onBack={() => {}} />);
    await screen.findByText("Activities done: 7 · Stars: 6");
    expect(screen.queryByRole("heading", { name: "Games" })).toBeNull();
  });

  it("sums each subject: done, stars, still practising", () => {
    expect(subjectTotals(PROGRESS.summaries, "maths")).toEqual({ done: 7, stars: 6, practising: 1 });
    expect(subjectTotals(PROGRESS.summaries, "spelling")).toEqual({ done: 0, stars: 0, practising: 0 });
  });

  it("shows three subject cards with counts only, topics by title, and planet bests", async () => {
    render(<MyProgress api={api(PROGRESS)} onBack={() => {}} />);
    expect(await screen.findByText("Activities done: 7 · Stars: 6")).toBeTruthy();
    expect(screen.getByText("Still practising: 1")).toBeTruthy();
    const spelling = screen.getByRole("heading", { name: "Spelling" }); // the icon's empty alt keeps the name the word
    expect(spelling.querySelector("img")?.getAttribute("src")).toBe(SUBJECT_ICONS.spelling); // Phase 66a
    expect(await screen.findByText("Moonbeam Colony: best 2 waves cleared")).toBeTruthy();
    act(() => screen.getAllByRole("button", { name: "Show topics" })[0]?.click());
    expect(screen.getByText("Count objects to 10")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/%|\bgrades?\b|\bage \d/i); // no percentages, grades or ages
  });

  it("the badge shelf: earned badges in colour, the rest outlined with their rule in words (Phase 52)", async () => {
    render(<MyProgress api={api({ ...PROGRESS, badges: { "first-steps": "2026-11-17T09:00:00Z" } })} onBack={() => {}} />);
    const earned = (await screen.findByText("First Steps")).closest("li");
    expect(earned?.className).toContain("badge-earned");
    expect(earned?.querySelector("img")?.getAttribute("src")).toBe("/assets/ui/badge-first-steps.png");
    const notYet = screen.getByText("Wobble Stopper").closest("li");
    expect(notYet?.querySelector("img")?.getAttribute("src")).toBe("/assets/ui/badge-boss-1-outline.png");
    expect(screen.getByText("Clear wave 10")).toBeTruthy();
    expect(screen.getAllByRole("listitem").filter((li) => li.classList.contains("badge"))).toHaveLength(13); // ten C12 badges + three challenge badges (Phase 53)
  });

  it("says so when there is nothing yet, and when it cannot load", async () => {
    render(<MyProgress api={api({ summaries: [], planets: {}, badges: {} })} onBack={() => {}} />);
    expect(await screen.findByText("Nothing here yet. Play a game to start!")).toBeTruthy();
    // UX7: the Maths and Spelling cards still show, each not started yet.
    expect(screen.getByRole("heading", { name: "Maths" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Spelling" })).toBeTruthy();
    expect(screen.getAllByText("Not started yet.")).toHaveLength(2);
    cleanup();
    render(<MyProgress api={api(null)} onBack={() => {}} />);
    expect(await screen.findByText(/couldn't load your progress/)).toBeTruthy();
  });
});

describe("UX7 polish", () => {
  it("puts the earned badges first, each group in the shelf's order", () => {
    const shelf = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
    expect(earnedFirst(shelf, ["c", "a"]).map((b) => b.id)).toEqual(["a", "c", "b", "d"]);
  });

  it("gives each game played its picture", async () => {
    render(<MyProgress api={api({ ...PROGRESS, games: [{ gameId: "flashcards", plays: 1, bestScore: 3, lastPlayedAt: "2026-12-08T10:00:00Z" }] })} onBack={() => {}} />);
    const game = await screen.findByRole("heading", { name: "Mission Flashcards" });
    expect(game.querySelector("img")?.getAttribute("src")).toBe("/assets/ui/tile-flashcards.svg");
  });
});

describe("badgeShelf (Gate M, LD9)", () => {
  it("adds each other released planet's campaign badge, named after it and drawn with the Moon's trophy", () => {
    const shelf = badgeShelf(["campaign-mars-1"], [
      { planetId: "luna-1", name: "Moonbeam Colony" },
      { planetId: "mars-1", name: "Red Dust" },
    ]);
    expect(shelf.filter((b) => b.id.startsWith("campaign-"))).toEqual([
      { id: "campaign-luna-1", name: "Colony Hero", rule: "Clear all 50 waves", art: "campaign-luna-1" },
      { id: "campaign-mars-1", name: "Red Dust Hero", rule: "Clear all 50 waves on Red Dust", art: "campaign-luna-1" },
    ]);
  });
});
