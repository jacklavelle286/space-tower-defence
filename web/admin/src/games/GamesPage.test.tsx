// @vitest-environment jsdom
// Admin → Games (Stage MG, MG2; ADR-0061): Make it for me fills a game from the bank and the library, the owner turns
// it on, saves the draft (R81) and publishes (R82); a deck by hand shows the bank's counts per year; a thin deck of a
// game that is on stops the save; a refusal says why.
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeAdminApi } from "../testing/fakeApi";
import { GamesPage } from "./GamesPage";
import { renderWithToasts } from "../testing/toasts";

let fake: FakeAdminApi;
beforeEach(() => {
  fake = new FakeAdminApi();
});
afterEach(cleanup);

const section = async (name: string) => screen.findByRole("region", { name });

describe("GamesPage", () => {
  it("makes a game for the owner, then saves and publishes it", async () => {
    const backdrop = fake.seedPicture("Moon base", "APPROVED", "UPLOAD", "background");
    renderWithToasts(<GamesPage api={fake.api} />);
    expect(await screen.findByText("Nothing is published yet: no game is on Home.")).toBeTruthy();
    const flashcards = await section("Mission Flashcards");
    expect(within(flashcards).getByText(/Draws multiple choice, pick a picture, pick a number, typed answers/u)).toBeTruthy();
    expect(within(flashcards).getByText("Not in the draft.")).toBeTruthy();
    expect(flashcards.querySelector(".game-chip")?.textContent).toBe("Not in the draft"); // UX3's chip

    fireEvent.click(within(flashcards).getByRole("button", { name: "Make it for me" }));
    const decks = within(flashcards).getByRole("table", { name: "Decks" });
    expect(within(decks).getByRole("rowheader", { name: "Add within 10" })).toBeTruthy();
    expect(within(decks).getByText(/R 12/u)).toBeTruthy();
    expect((within(flashcards).getByRole("checkbox", { name: /Moon base/u }) as HTMLInputElement).checked).toBe(true);
    expect(within(flashcards).getByText(/No approved cards yet: draw or upload one on the Pictures page\./u)).toBeTruthy();

    expect(flashcards.querySelector(".game-chip")?.textContent).toBe("Off");
    expect(flashcards.querySelector(".game-decks-line")?.textContent).toMatch(/Add within 10/u);
    expect(flashcards.querySelector("details.game-edit > summary")?.textContent).toBe("Edit");
    fireEvent.click(within(flashcards).getByRole("checkbox", { name: /On Home/u }));
    expect(flashcards.querySelector(".game-chip")?.textContent).toBe("On");
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText("Draft saved (revision 1).")).toBeTruthy();
    expect(fake.gamesDraft?.games).toEqual([
      expect.objectContaining({ gameId: "flashcards", enabled: true, assets: { background: [backdrop.id], card: [] } }),
    ]);

    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByText("Published as g1. Home shows the games that are on.")).toBeTruthy();
    expect(fake.calls.filter((c) => c.name === "publishGames")).toEqual([{ name: "publishGames", args: [1] }]);
    expect(screen.getByText("Live: g1, with Mission Flashcards.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Publish" }) as HTMLButtonElement).disabled).toBe(true); // nothing new
  });

  it("offers Make it for me only when the bank is deep enough, and asks before replacing decks", async () => {
    renderWithToasts(<GamesPage api={fake.api} />);
    const match = await section("Alien Match");
    expect((within(match).getByRole("button", { name: "Make it for me" }) as HTMLButtonElement).disabled).toBe(true);
    expect(within(match).getByText(/needs a topic with at least 12 published questions/u)).toBeTruthy();

    const rocket = await section("Rocket Countdown");
    fireEvent.click(within(rocket).getByRole("button", { name: "Add by hand" }));
    expect(screen.getByText("Rocket Countdown: give it at least one deck.")).toBeTruthy();
    fireEvent.click(within(rocket).getByRole("button", { name: "Make it for me" }));
    fireEvent.click(within(rocket).getByRole("button", { name: "Make it for me" }));
    expect(await screen.findByRole("dialog", { name: /Replace Rocket Countdown’s decks/u })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("adds a deck by hand with the counts per year, and a thin deck of a game that is on stops the save", async () => {
    renderWithToasts(<GamesPage api={fake.api} />);
    const flashcards = await section("Mission Flashcards");
    fireEvent.click(within(flashcards).getByRole("button", { name: "Add by hand" }));
    fireEvent.change(within(flashcards).getByLabelText("Title"), { target: { value: "Shapes" } });
    const topics = within(flashcards).getByLabelText(/^Topics/u) as HTMLSelectElement;
    expect(within(topics).getByRole("option", { name: "Name 2D shapes (R 4)" })).toBeTruthy();
    expect(within(topics).getByRole("option", { name: "Build CVC words (none yet)" })).toBeTruthy(); // ARRANGE
    within(topics).getByRole<HTMLOptionElement>("option", { name: "Name 2D shapes (R 4)" }).selected = true;
    fireEvent.change(topics);
    fireEvent.click(within(flashcards).getByRole("checkbox", { name: "Reception (4)" }));
    fireEvent.click(within(flashcards).getByRole("button", { name: "Add deck" }));
    expect(within(flashcards).getByRole("rowheader", { name: "Shapes" })).toBeTruthy();
    expect((screen.getByRole("button", { name: "Save draft" }) as HTMLButtonElement).disabled).toBe(false); // off: fine

    fireEvent.click(within(flashcards).getByRole("checkbox", { name: /On Home/u }));
    expect(screen.getByText("Mission Flashcards: “Shapes” has 4 questions for R; a play needs 6.")).toBeTruthy();
    expect(within(flashcards).getByText(/R 4 \(too few\)/u)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Save draft" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("says why a publish was refused", async () => {
    fake.gamesDraft = {
      revision: 3,
      updatedAt: "2026-12-08T09:00:00Z",
      games: [{ gameId: "flashcards", enabled: false, decks: [{ deckId: "a", title: "A", schoolYears: [0], topics: ["maths-add-within10"] }], options: {}, assets: {} }],
    };
    fake.gamesRefusal = "FROZEN";
    renderWithToasts(<GamesPage api={fake.api} />);
    expect(await screen.findByText(/Draft revision 3\./u)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByText("Publishing is switched off (the game data is frozen).")).toBeTruthy();
  });
});
