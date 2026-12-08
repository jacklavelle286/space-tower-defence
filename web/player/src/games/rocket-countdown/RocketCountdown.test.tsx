// @vitest-environment jsdom
// MG5 exit criteria on the client: a Rocket Countdown play against the fake play server (R77-R79), through the real
// serial queue and lease, on a fixed clock. The countdown is the one the play pinned (longer for Reception to Year 2,
// chosen by the server); right answers are fuel and count in the record; when the countdown ends the rocket always
// launches, even with no fuel, and the play finishes.
import { ClipPlayer, memoryClipStore } from "@scd/shared/audio";
import { FakeAudio, FakeSpeech } from "@scd/shared/audio/testing";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COPY } from "../../copy/en-GB";
import { DEV_REGISTRY, ROCKET_ACTIVITIES } from "../../dev/fakePlays";
import { FakeRunServer } from "../../dev/fakeRunServer";
import { PlayLease } from "../../run/lease";
import { apiFor, CLIP, SESSION_ID, testGameData } from "../../run/testing";
import { PROTOCOL_VERSION } from "../../sync/protocol";
import { SyncQueue } from "../../sync/queue";
import { GameScreen } from "../GameScreen";
import { parseRegistry } from "../registry";

beforeEach(() => {
  // Only the countdown's clock is fake: promises and the queue's timeouts run as they do.
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
  vi.setSystemTime(new Date("2026-12-08T10:00:00Z"));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function setup(registry: unknown = DEV_REGISTRY, schoolYear = 1) {
  const server = new FakeRunServer({ data: testGameData(), clip: CLIP, urlFor: () => "https://audio.example.test/x", now: () => "2026-12-08T10:00:00Z" });
  const api = apiFor(server);
  // The development backend passes the profile's school year; the test does the same.
  const startPlay = server.startPlay.bind(server);
  server.startPlay = (body) => startPlay(body, schoolYear);
  const queue = new SyncQueue({ transport: api, protocolVersion: PROTOCOL_VERSION });
  const lease = new PlayLease({ api, queue, sessionId: SESSION_ID, deviceLabel: "Chrome on Linux", visible: () => true });
  const speech = new FakeSpeech([]);
  const clips = new ClipPlayer({ requestSpeech: speech.requestSpeech, store: memoryClipStore(), output: new FakeAudio([]), download: speech.download, online: () => true });
  const onHome = vi.fn();
  const loadGames = async () => parseRegistry(registry, "g1");
  render(<GameScreen gameId="rocket-countdown" deckId="quick-sums" services={{ api, queue, lease, clips, loadGames, onHome, onSignIn: () => undefined }} />);
  return { server, onHome };
}

/** The sum on screen, answered right (or wrong) in the typed box, then Check. */
async function answer(right = true) {
  const heading = await screen.findByRole("heading", { level: 2, name: /^What is \d+ \+ \d+\?$/u });
  const activity = ROCKET_ACTIVITIES.find((a) => a.prompt.text === heading.textContent)!;
  const given = right ? activity.answerSpecification.accepted[0]! : "99";
  fireEvent.change(screen.getByRole("textbox"), { target: { value: given } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: COPY.learning.check })));
  return heading.textContent;
}

/** Wait for something that changes nothing on screen: waitFor polls with setInterval, which these tests fake. */
async function until(check: () => boolean) {
  for (let n = 0; n < 200 && !check(); n += 1) await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
}

async function tick(ms: number) {
  await act(async () => vi.advanceTimersByTime(ms));
}

describe("Rocket Countdown", () => {
  it("fuels the rocket with right answers, then launches it when the countdown ends", async () => {
    const { server } = setup();
    // Year 1: the young countdown, 90 seconds; nothing runs until Start.
    await screen.findByText(COPY.rocket.intro);
    expect(screen.getByText(COPY.rocket.timeLeft("1:30"))).toBeTruthy();
    await tick(5000);
    fireEvent.click(screen.getByRole("button", { name: COPY.rocket.start }));
    expect(screen.getByText(COPY.rocket.timeLeft("1:30"))).toBeTruthy();

    const first = await answer();
    expect(await screen.findByText(COPY.rocket.fuel(1))).toBeTruthy();
    const second = await screen.findByRole("heading", { level: 2 });
    expect(second.textContent).not.toBe(first); // the next question at once, no Continue
    await answer(false); // a miss: tried again, no fuel
    expect(screen.getByText(COPY.rocket.fuel(1))).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(second.textContent);
    await answer();
    expect(screen.getByText(COPY.rocket.fuel(2))).toBeTruthy();

    await tick(60_000);
    expect(screen.getByText(COPY.rocket.timeLeft("0:30"))).toBeTruthy();
    expect(document.querySelector(".rocket-countdown-top [role=status]")?.textContent).toBe(COPY.rocket.secondsLeft(30));
    await tick(30_000);
    expect(await screen.findByRole("heading", { name: COPY.rocket.liftOff })).toBeTruthy();
    expect(screen.getByText(COPY.rocket.flew(2))).toBeTruthy(); // two right: above the clouds
    await screen.findByRole("button", { name: COPY.rocket.playAgain }); // saved

    const progress = (await server.progress()).body as { summaries: { completed: number; succeeded: number; failed: number }[]; games: { gameId: string; bestScore: number }[] };
    expect(progress.summaries[0]).toMatchObject({ completed: 2, succeeded: 2, failed: 0 }); // the miss was tried again and right
    expect(progress.games).toEqual([expect.objectContaining({ gameId: "rocket-countdown", plays: 1, bestScore: 2 })]);
  });

  it("says on Home how high the best play flew", () => {
    expect(COPY.playGames.best(0, "rocket-countdown")).toBe("Best: just off the launch pad");
    expect(COPY.playGames.best(8, "rocket-countdown")).toBe("Best: to the Moon");
  });

  it("gives Year 3 the shorter countdown the play pinned", async () => {
    setup(DEV_REGISTRY, 3);
    await screen.findByText(COPY.rocket.intro);
    expect(screen.getByText(COPY.rocket.timeLeft("1:00"))).toBeTruthy();
  });

  it("launches even with no fuel: there is no fail state", async () => {
    setup();
    fireEvent.click(await screen.findByRole("button", { name: COPY.rocket.start }));
    await screen.findByRole("heading", { level: 2 });
    await tick(90_000);
    expect(await screen.findByRole("heading", { name: COPY.rocket.liftOff })).toBeTruthy();
    expect(screen.getByText(COPY.rocket.flew(0))).toBeTruthy();
    expect(COPY.rocket.flew(0)).toBe("Your rocket flew just off the launch pad!");
  });

  it("launches as soon as the questions run out", async () => {
    setup();
    fireEvent.click(await screen.findByRole("button", { name: COPY.rocket.start }));
    for (let n = 0; n < ROCKET_ACTIVITIES.length; n += 1) await answer();
    expect(await screen.findByRole("heading", { name: COPY.rocket.liftOff })).toBeTruthy();
    expect(screen.getByText(COPY.rocket.flew(ROCKET_ACTIVITIES.length))).toBeTruthy();
  });

  it("uses the game's approved rocket when the registry has one", async () => {
    const id = `lib-${"b".repeat(32)}`;
    const registry = { ...DEV_REGISTRY, games: DEV_REGISTRY.games.map((g) => (g.gameId === "rocket-countdown" ? { ...g, assets: { rocket: [id] } } : g)) };
    setup(registry);
    await screen.findByText(COPY.rocket.intro);
    expect(document.querySelector(".rocket-countdown-rocket img")?.getAttribute("src")).toBe(`/pictures/v1/${id}.png`);
  });

  it("Save and exit finishes the play and goes home", async () => {
    const { server, onHome } = setup();
    fireEvent.click(await screen.findByRole("button", { name: COPY.rocket.start }));
    await answer();
    fireEvent.click(screen.getByRole("button", { name: COPY.learning.saveAndExit }));
    await until(() => onHome.mock.calls.length > 0);
    expect(onHome).toHaveBeenCalled();
    expect(server.log.some((line) => line.endsWith("/answers finish"))).toBe(true);
  });
});
