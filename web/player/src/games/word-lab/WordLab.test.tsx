// @vitest-environment jsdom
// MG6 exit criteria on the client: the existing spelling questions (ARRANGE LETTERS) played by catching letter aliens,
// against the fake play server (R77-R79), through the real serial queue and lease. The catch order is the ARRANGE
// LETTERS answer: the server judges it as it judges the panel's, and it counts in the record.
import { ClipPlayer, memoryClipStore } from "@scd/shared/audio";
import { FakeAudio, FakeSpeech } from "@scd/shared/audio/testing";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { COPY } from "../../copy/en-GB";
import { DEV_REGISTRY, SPELL_ACTIVITIES } from "../../dev/fakePlays";
import { FakeRunServer } from "../../dev/fakeRunServer";
import { PlayLease } from "../../run/lease";
import { apiFor, CLIP, SESSION_ID, testGameData } from "../../run/testing";
import { PROTOCOL_VERSION } from "../../sync/protocol";
import { SyncQueue } from "../../sync/queue";
import { GameScreen } from "../GameScreen";
import { parseRegistry } from "../registry";

afterEach(cleanup);

function setup(registry: unknown = DEV_REGISTRY) {
  const server = new FakeRunServer({ data: testGameData(), clip: CLIP, urlFor: () => "https://audio.example.test/x", now: () => "2026-12-08T10:00:00Z" });
  const api = apiFor(server);
  const queue = new SyncQueue({ transport: api, protocolVersion: PROTOCOL_VERSION });
  const lease = new PlayLease({ api, queue, sessionId: SESSION_ID, deviceLabel: "Chrome on Linux", visible: () => true });
  const speech = new FakeSpeech([]);
  const clips = new ClipPlayer({ requestSpeech: speech.requestSpeech, store: memoryClipStore(), output: new FakeAudio([]), download: speech.download, online: () => true });
  const onHome = vi.fn();
  const loadGames = async () => parseRegistry(registry, "g1");
  render(<GameScreen gameId="word-lab" deckId="spell-it" services={{ api, queue, lease, clips, loadGames, onHome, onSignIn: () => undefined }} />);
  return { server, onHome };
}

const field = () => within(screen.getByRole("group", { name: COPY.wordLab.field }));
const alien = (letters: string) => field().getAllByRole("button", { name: COPY.wordLab.alien(letters) })[0]!;

/** The word on screen: its cue's alt text names it in the dev deck ("a cat" -> cat). */
async function currentWord(): Promise<string> {
  await screen.findByRole("group", { name: COPY.wordLab.field });
  await act(async () => undefined); // the word's effects (its key listener, its focus) have run
  const alt = (document.querySelector(".word-lab-cue img") as HTMLImageElement).alt;
  return SPELL_ACTIVITIES.find((a) => (a.activityPayload as { cue: { alt: string } }).cue.alt === alt)!.answerSpecification.accepted[0]!;
}

/** Catch the word's tiles by their buttons, in order ("fish": f, i, sh). */
async function spell(tiles: readonly string[]) {
  for (const t of tiles) await act(async () => fireEvent.click(alien(t)));
}

const TILES: Record<string, string[]> = { cat: ["c", "a", "t"], dog: ["d", "o", "g"], fish: ["f", "i", "sh"], moon: ["m", "o", "o", "n"], hat: ["h", "a", "t"], fox: ["f", "o", "x"] };

describe("Word Lab: spell it", () => {
  it("spells each word by catching letter aliens; a word right counts, a miss is tried again", async () => {
    const { server } = setup();
    await screen.findByText(COPY.wordLab.wordOf(1, 6));
    const first = await currentWord();
    // A miss: the extra tile first. The letters float free again and it is tried again.
    const values = (SPELL_ACTIVITIES.find((a) => a.answerSpecification.accepted[0] === first)!.activityPayload as { tiles: { value: string }[] }).tiles.map((t) => t.value);
    const extra = values.find((v) => !TILES[first]!.includes(v))!; // the tile that is not in the word
    const wrong = [extra, ...TILES[first]!.slice(1)];
    await spell(wrong);
    await waitFor(() => expect(document.querySelector(".word-lab-note")?.textContent).toBe(COPY.wordLab.tryAgain(2)));
    expect(field().getAllByRole("button")).toHaveLength(4); // every alien floats again
    await spell(TILES[first]!);
    expect(await screen.findByText(COPY.wordLab.spelled(first))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: COPY.wordLab.nextWord }));

    for (let n = 2; n <= 6; n += 1) {
      await screen.findByText(COPY.wordLab.wordOf(n, 6));
      await spell(TILES[await currentWord()]!);
      fireEvent.click(await screen.findByRole("button", { name: COPY.wordLab.nextWord }));
    }

    expect(await screen.findByRole("heading", { name: COPY.wordLab.finished })).toBeTruthy();
    expect(screen.getByText(COPY.wordLab.right(6))).toBeTruthy();
    const progress = (await server.progress()).body as { summaries: { completed: number; succeeded: number; failed: number }[]; games: { gameId: string; bestScore: number }[] };
    expect(progress.summaries[0]).toMatchObject({ completed: 6, succeeded: 6, failed: 0 });
    expect(progress.games).toEqual([expect.objectContaining({ gameId: "word-lab", plays: 1, bestScore: 6 })]);
    const play = server.state.plays!.plays[0]!;
    expect(play.items[0]!.attempts.map((a) => a.answer)).toEqual([wrong.join(""), first]); // what was sent: the letters' values in order
  });

  it("catches by keys: a letter key catches its alien, Backspace lets the last one go, the arrows move", async () => {
    setup();
    const word = await currentWord();
    const letters = TILES[word]!;
    fireEvent.keyDown(document.body, { key: letters[0]!.toUpperCase() });
    expect(field().getAllByRole("button")).toHaveLength(3);
    expect(document.querySelector(".word-lab-spaces")?.textContent).toBe(letters[0]);
    fireEvent.keyDown(document.body, { key: "Backspace" });
    expect(field().getAllByRole("button")).toHaveLength(4);
    const buttons = field().getAllByRole("button");
    expect(buttons.filter((b) => b.tabIndex === 0)).toHaveLength(1); // one tab stop for the aliens
    buttons[0]!.focus();
    fireEvent.keyDown(buttons[0]!, { key: "ArrowRight" });
    expect(document.activeElement).toBe(buttons[1]);
    fireEvent.keyDown(buttons[1]!, { key: "End" });
    expect(document.activeElement).toBe(buttons[3]);
    await act(async () => fireEvent.click(buttons[3]!)); // Enter on a button is a click: caught, the focus stays in the field
    expect(field().getAllByRole("button")).toHaveLength(3);
    expect(document.activeElement).toBe(field().getAllByRole("button")[2]);
  });

  it("shows the word after the last try, and moves on", async () => {
    const { server } = setup();
    const word = await currentWord();
    const wrong = [...TILES[word]!].reverse(); // "tac": no word of the dev deck reads the same backwards
    for (let n = 0; n < 3; n += 1) await spell(wrong);
    expect(await screen.findByText(COPY.wordLab.theWordWas(word))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: COPY.wordLab.nextWord }));
    await screen.findByText(COPY.wordLab.wordOf(2, 6));
    await waitFor(() => expect(server.state.plays!.plays[0]!.items[0]!.status).toBe("FAILED"));
  });

  it("draws the letters on the game's approved aliens when it has them", async () => {
    const ids = [`lib-${"c".repeat(32)}`, `lib-${"d".repeat(32)}`];
    const registry = { ...DEV_REGISTRY, games: DEV_REGISTRY.games.map((g) => (g.gameId === "word-lab" ? { ...g, assets: { alien: ids } } : g)) };
    setup(registry);
    await currentWord();
    const pictures = field().getAllByRole("button").map((b) => b.querySelector("img")?.getAttribute("src"));
    expect(pictures).toEqual([`/pictures/v1/${ids[0]}.png`, `/pictures/v1/${ids[1]}.png`, `/pictures/v1/${ids[0]}.png`, `/pictures/v1/${ids[1]}.png`]);
  });

  it("says on Home the best in words", () => {
    expect(COPY.playGames.best(1, "word-lab")).toBe("Best: 1 word");
    expect(COPY.playGames.best(7, "word-lab")).toBe("Best: 7 words");
  });

  it("Save and exit finishes the play and goes home", async () => {
    const { server, onHome } = setup();
    await currentWord();
    fireEvent.click(screen.getByRole("button", { name: COPY.wordLab.saveAndExit }));
    await waitFor(() => expect(onHome).toHaveBeenCalled());
    expect(server.log.some((line) => line.endsWith("/answers finish"))).toBe(true);
  });
});
