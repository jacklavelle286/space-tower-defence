// @vitest-environment jsdom
// Home's games row (MG3): the games that are on with a deck for the child's year, each with Play and the child's best;
// Play opens the only deck, or asks which when there are several.
import type { Progress } from "@scd/shared";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { COPY } from "../copy/en-GB";
import { DEV_REGISTRY } from "../dev/fakePlays";
import { GameRow } from "./GameRow";
import { parseRegistry, type GamesRegistry } from "./registry";

afterEach(cleanup);

const PROGRESS: Progress = { summaries: [], games: [{ gameId: "flashcards", plays: 3, bestScore: 5, lastPlayedAt: "2026-12-08T10:00:00Z" }], planets: {}, badges: {} };

function renderRow(schoolYear: number, registry: GamesRegistry | null = parseRegistry(DEV_REGISTRY, "g1"), progress: Progress = PROGRESS) {
  const onPlay = vi.fn();
  render(
    <GameRow
      schoolYear={schoolYear}
      loadGames={async () => registry}
      getProgress={async () => ({ kind: "ok", status: 200, body: progress })}
      onPlay={onPlay}
      disabled={false}
    />,
  );
  return onPlay;
}

describe("the games row", () => {
  it("shows each game that is on with its best, and Play opens the year's only deck", async () => {
    const onPlay = renderRow(0);
    const card = await screen.findByRole("listitem", { name: "Mission Flashcards" });
    expect(within(card).getByText(COPY.playGames.blurbs["flashcards"]!)).toBeTruthy();
    expect(await within(card).findByText("Best: 5 right")).toBeTruthy();
    fireEvent.click(within(card).getByRole("button", { name: "Play Mission Flashcards" }));
    expect(onPlay).toHaveBeenCalledWith("flashcards", "adding");
  });

  it("asks which deck when the year has several", async () => {
    const onPlay = renderRow(1, undefined, { summaries: [], planets: {}, badges: {} }); // a server before MG3: no games
    const card = await screen.findByRole("listitem", { name: "Mission Flashcards" });
    expect(within(card).getByText(COPY.playGames.notPlayed)).toBeTruthy();
    fireEvent.click(within(card).getByRole("button", { name: "Play Mission Flashcards" }));
    const dialog = screen.getByRole("dialog", { name: "Mission Flashcards: choose a deck" });
    expect(within(dialog).getAllByRole("button").map((b) => b.textContent)).toEqual(["Adding to 10", "More adding", "Back"]);
    fireEvent.click(within(dialog).getByRole("button", { name: "More adding" }));
    expect(onPlay).toHaveBeenCalledWith("flashcards", "more-adding");
  });

  it("shows nothing when no game is published, or none is on for the year", async () => {
    renderRow(0, null);
    await act(async () => undefined);
    expect(screen.queryByRole("heading", { name: COPY.playGames.heading })).toBeNull();
  });
});
