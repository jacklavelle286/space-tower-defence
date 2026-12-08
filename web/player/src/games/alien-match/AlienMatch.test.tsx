// @vitest-environment jsdom
// MG4 exit criteria on the client: an Alien Match play of 6 pairs against the fake play server (R77-R79), through the
// real serial queue and lease. A made pair counts in the record; a wrong turn-over sends nothing, so it never counts.
import { ClipPlayer, memoryClipStore } from "@scd/shared/audio";
import { FakeAudio, FakeSpeech } from "@scd/shared/audio/testing";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { COPY } from "../../copy/en-GB";
import { DEV_REGISTRY, FLASHCARD_ACTIVITIES } from "../../dev/fakePlays";
import { FakeRunServer } from "../../dev/fakeRunServer";
import { PlayLease } from "../../run/lease";
import { apiFor, CLIP, SESSION_ID, testGameData } from "../../run/testing";
import { PROTOCOL_VERSION } from "../../sync/protocol";
import { SyncQueue } from "../../sync/queue";
import { GameScreen } from "../GameScreen";
import { parseRegistry } from "../registry";

afterEach(cleanup);

function setup(registry: unknown = DEV_REGISTRY, onSignIn: () => void = () => undefined) {
  const server = new FakeRunServer({ data: testGameData(), clip: CLIP, urlFor: () => "https://audio.example.test/x", now: () => "2026-12-08T10:00:00Z" });
  const api = apiFor(server);
  const queue = new SyncQueue({ transport: api, protocolVersion: PROTOCOL_VERSION });
  const lease = new PlayLease({ api, queue, sessionId: SESSION_ID, deviceLabel: "Chrome on Linux", visible: () => true });
  const speech = new FakeSpeech([]);
  const clips = new ClipPlayer({ requestSpeech: speech.requestSpeech, store: memoryClipStore(), output: new FakeAudio([]), download: speech.download, online: () => true });
  const onHome = vi.fn();
  const loadGames = async () => parseRegistry(registry, "g1");
  const screenWith = (signIn: () => void) => (
    <GameScreen gameId="alien-match" deckId="sums" services={{ api, queue, lease, clips, loadGames, onHome, onSignIn: signIn }} />
  );
  const { rerender } = render(screenWith(onSignIn));
  return { server, onHome, rerender: (signIn: () => void) => rerender(screenWith(signIn)) };
}

/** The answer card's text for a dev question ("What is 2 + 3?" -> "5"). */
function answerOf(prompt: string): string {
  const activity = FLASHCARD_ACTIVITIES.find((a) => a.prompt.text === prompt)!;
  const payload = activity.activityPayload as { options: { id: string; text: string }[] };
  return payload.options.find((o) => o.id === activity.answerSpecification.accepted[0])!.text;
}

const cards = () => screen.getAllByRole("button", { name: /^Card \d+/u });
const labelOf = (i: number) => cards()[i]!.getAttribute("aria-label") ?? "";

describe("Alien Match", () => {
  it("finds 6 pairs: a made pair counts, a miss sends nothing", async () => {
    const { server } = setup();
    await screen.findByText(COPY.alienMatch.found(0, 6) + " · " + COPY.alienMatch.tries(0));
    expect(cards()).toHaveLength(12);
    expect(labelOf(0)).toBe(COPY.alienMatch.faceDown(1));

    // Look at every card two at a time, as a child would, remembering what each one says.
    const seen = new Map<number, string>();
    for (let i = 0; i < 12; i += 2) {
      fireEvent.click(cards()[i]!);
      seen.set(i, labelOf(i));
      fireEvent.click(cards()[i + 1]!);
      seen.set(i + 1, labelOf(i + 1));
    }
    const missesSent = server.log.filter((line) => line.includes("/answers")).length;
    // Then match each question with its answer card.
    for (const [q, label] of seen) {
      if (screen.queryAllByRole("button", { name: /^Card \d+/u }).length === 0) break; // the last pair finished the play
      const question = /question: (.*)$/u.exec(label)?.[1];
      if (question === undefined || labelOf(q).includes("pair found")) continue;
      const a = [...seen].find(([, l]) => l.endsWith(`answer: ${answerOf(question)}`) || l.endsWith(`pair found: ${answerOf(question)}`))![0];
      if (labelOf(a).includes("pair found")) continue;
      fireEvent.click(cards()[q]!);
      fireEvent.click(cards()[a]!);
    }

    expect(await screen.findByRole("heading", { name: COPY.alienMatch.finished })).toBeTruthy();
    expect(screen.getByText(/^You found 6 pairs in \d+ tries\.$/u)).toBeTruthy();
    expect(missesSent).toBeLessThanOrEqual(6); // only the pairs made by chance in the first look were sent
    const progress = (await server.progress()).body as { summaries: { completed: number; succeeded: number; failed: number }[]; games: { gameId: string; bestScore: number }[] };
    expect(progress.summaries[0]).toMatchObject({ completed: 6, succeeded: 6, failed: 0 }); // no miss ever counted
    expect(progress.games).toEqual([expect.objectContaining({ gameId: "alien-match", plays: 1, bestScore: 6 })]);
  });

  it("moves between cards with the arrow keys, and turns one over with Enter", async () => {
    setup();
    await waitFor(() => expect(cards()).toHaveLength(12));
    const first = cards()[0]!;
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    expect(document.activeElement).toBe(cards()[1]);
    fireEvent.keyDown(cards()[1]!, { key: "ArrowDown" });
    expect(document.activeElement).toBe(cards()[5]);
    fireEvent.keyDown(cards()[5]!, { key: "End" });
    expect(document.activeElement).toBe(cards()[11]);
    expect(cards().filter((c) => c.tabIndex === 0)).toEqual([cards()[11]]); // one tab stop for the grid
    fireEvent.click(cards()[11]!); // Enter on a button is a click
    expect(labelOf(11)).toMatch(/^Card 12, (question|answer): /u);
    expect(screen.getByRole("status").textContent).toBe(COPY.alienMatch.turnAnother);
  });

  it("uses the game's approved card back when the registry has one", async () => {
    const id = `lib-${"a".repeat(32)}`;
    const registry = { ...DEV_REGISTRY, games: DEV_REGISTRY.games.map((g) => (g.gameId === "alien-match" ? { ...g, assets: { card: [id] } } : g)) };
    setup(registry);
    await waitFor(() => expect(cards()).toHaveLength(12));
    expect(cards()[0]!.querySelector("img")?.getAttribute("src")).toBe(`/pictures/v1/${id}.png`);
  });

  it("starts one play, even when the shell renders again with new service functions", async () => {
    const { server, rerender } = setup();
    await waitFor(() => expect(cards()).toHaveLength(12));
    fireEvent.click(cards()[0]!);
    rerender(() => undefined); // a new onSignIn, as the shell once passed on every render
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(server.log.filter((line) => line === "POST /api/plays")).toHaveLength(1);
    expect(labelOf(0)).toMatch(/^Card 1, (question|answer): /u); // the same board, the card still up
  });

  it("Save and exit finishes the play and goes home", async () => {
    const { server, onHome } = setup();
    await waitFor(() => expect(cards()).toHaveLength(12));
    fireEvent.click(screen.getByRole("button", { name: COPY.alienMatch.saveAndExit }));
    await waitFor(() => expect(onHome).toHaveBeenCalled());
    expect(server.log.some((line) => line.endsWith("/answers finish"))).toBe(true);
  });
});
