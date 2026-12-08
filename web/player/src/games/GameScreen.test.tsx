// @vitest-environment jsdom
// MG3 exit criteria on the client: a Mission Flashcards deck is played against the fake play server (R77-R79 with the
// server's judging and boxes), through the real serial queue and lease. A missed card comes back in the deck; at the
// finish the known cards are in box 2 (due tomorrow) and the missed one in box 1.
import { ClipPlayer, memoryClipStore } from "@scd/shared/audio";
import { FakeAudio, FakeSpeech } from "@scd/shared/audio/testing";
import { PANEL_COPY } from "@scd/shared/learning";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { COPY } from "../copy/en-GB";
import { DEV_REGISTRY, FLASHCARD_ACTIVITIES } from "../dev/fakePlays";
import { FakeRunServer } from "../dev/fakeRunServer";
import { PlayLease } from "../run/lease";
import { apiFor, CLIP, SESSION_ID, testGameData } from "../run/testing";
import { PROTOCOL_VERSION } from "../sync/protocol";
import { SyncQueue } from "../sync/queue";
import { GameScreen } from "./GameScreen";
import { parseRegistry } from "./registry";

afterEach(cleanup);

const NOW = "2026-12-08T10:00:00Z";

function setup(gameId = "flashcards") {
  const server = new FakeRunServer({ data: testGameData(), clip: CLIP, urlFor: () => "https://audio.example.test/x", now: () => NOW });
  const api = apiFor(server);
  const queue = new SyncQueue({ transport: api, protocolVersion: PROTOCOL_VERSION });
  const lease = new PlayLease({ api, queue, sessionId: SESSION_ID, deviceLabel: "Chrome on Linux", visible: () => true });
  const speech = new FakeSpeech([]);
  const clips = new ClipPlayer({ requestSpeech: speech.requestSpeech, store: memoryClipStore(), output: new FakeAudio([]), download: speech.download, online: () => true });
  const onHome = vi.fn();
  render(
    <GameScreen
      gameId={gameId}
      deckId="adding"
      services={{ api, queue, lease, clips, loadGames: async () => parseRegistry(DEV_REGISTRY, "g1"), onHome, onSignIn: () => undefined }}
    />,
  );
  return { server, onHome, lease };
}

/** The right answer's text for a dev card, from its prompt ("What is 2 + 3?"). */
function rightText(prompt: string): string {
  const activity = FLASHCARD_ACTIVITIES.find((a) => a.prompt.text === prompt)!;
  const payload = activity.activityPayload as { options: { id: string; text: string }[] };
  return payload.options.find((o) => o.id === activity.answerSpecification.accepted[0])!.text;
}

async function answerShown(right: boolean): Promise<string> {
  const prompt = (await screen.findByText(/^What is \d \+ \d\?$/u)).textContent!;
  const wanted = right ? rightText(prompt) : (["1", "2", "4", "6", "8", "9", "11"].find((t) => t !== rightText(prompt) && screen.queryByRole("radio", { name: new RegExp(`: ${t}$`, "u") })) ?? "");
  fireEvent.click(screen.getByRole("radio", { name: new RegExp(`: ${wanted}$`, "u") }));
  fireEvent.click(screen.getByRole("button", { name: PANEL_COPY.check }));
  return prompt;
}

describe("Mission Flashcards", () => {
  it("plays a deck: a missed card comes back, and the finish shows the boxes", async () => {
    const { server } = setup();
    expect(await screen.findByText(COPY.flashcards.cardOf(1, 6))).toBeTruthy();
    expect(screen.getByText("Adding to 10")).toBeTruthy();

    const missed = await answerShown(false);
    expect(await screen.findByText(COPY.flashcards.missed)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: COPY.flashcards.nextCard }));

    for (let card = 0; card < 5; card += 1) {
      await answerShown(true);
      fireEvent.click(await screen.findByRole("button", { name: PANEL_COPY.continue }));
    }
    // The missed card comes back, last, with its wrong try greyed.
    expect(await screen.findByText(missed)).toBeTruthy();
    expect(screen.getByRole("radio", { name: /, tried$/u })).toBeTruthy();
    await answerShown(true);
    fireEvent.click(await screen.findByRole("button", { name: PANEL_COPY.continue }));

    expect(await screen.findByRole("heading", { name: COPY.flashcards.finished })).toBeTruthy();
    expect(screen.getByText(COPY.flashcards.right(6))).toBeTruthy();
    const boxes = screen.getAllByRole("listitem").map((li) => li.textContent);
    expect(boxes).toEqual([
      `${COPY.flashcards.box(1)}${COPY.flashcards.cards(1)}${COPY.flashcards.boxWhen(0)}`,
      `${COPY.flashcards.box(2)}${COPY.flashcards.cards(5)}${COPY.flashcards.boxWhen(1)}`,
      `${COPY.flashcards.box(3)}${COPY.flashcards.cards(0)}${COPY.flashcards.boxWhen(3)}`,
    ]);

    // The server's record: one play, its best, and the cards' boxes (a known card is due on a later day).
    const plays = server.state.plays!;
    expect(plays.games["flashcards"]).toEqual({ plays: 1, bestScore: 6, lastPlayedAt: NOW });
    const missedId = FLASHCARD_ACTIVITIES.find((a) => a.prompt.text === missed)!.activityId;
    expect(plays.cards[missedId]).toEqual({ box: 1, dueAt: NOW });
    expect(Object.values(plays.cards).filter((c) => c.box === 2 && c.dueAt === "2026-12-09T10:00:00Z")).toHaveLength(5);
    expect(server.log.filter((l) => l.endsWith(" finish"))).toHaveLength(1);
  });

  it("Save and exit finishes the deck early and goes home", async () => {
    const { server, onHome } = setup();
    await answerShown(true);
    fireEvent.click(await screen.findByRole("button", { name: PANEL_COPY.saveAndExit }));
    await waitFor(() => expect(onHome).toHaveBeenCalled());
    const play = server.state.plays!.plays[0]!;
    expect([play.status, play.items.filter((i) => i.status === "SUCCEEDED").length]).toEqual(["FINISHED", 1]);
    expect(Object.keys(server.state.plays!.cards)).toHaveLength(1); // only the card answered moves
  });

  it("says a game this player does not know is coming", async () => {
    const { onHome } = setup("space-race");
    expect(screen.getByText(COPY.playGames.comingLater)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: COPY.playGames.home }));
    expect(onHome).toHaveBeenCalled();
  });
});
