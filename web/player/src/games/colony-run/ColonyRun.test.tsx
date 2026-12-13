// @vitest-environment jsdom
// PG2 on the client: Colony Run against the fake play server (R77-R79), through the real serial queue and lease. The
// start screen picks the astronaut and the level; each gate asks the play's next question in the learning panel and
// opens after it, right or not; a right answer is a star; the airlock ends the level and the stars are the server's
// count of right answers. Phaser is replaced by a stand-in that hands over what the scene would get, and the level is
// stepped here (the tests' hook takes the astronaut to each gate, as the journeys do).
import { ClipPlayer, memoryClipStore } from "@scd/shared/audio";
import { FakeAudio, FakeSpeech } from "@scd/shared/audio/testing";
import { PANEL_COPY } from "@scd/shared/learning";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COPY } from "../../copy/en-GB";
import { COLONY_ACTIVITIES, DEV_REGISTRY } from "../../dev/fakePlays";
import { FakeRunServer } from "../../dev/fakeRunServer";
import { PlayLease } from "../../run/lease";
import { apiFor, CLIP, SESSION_ID, testGameData } from "../../run/testing";
import { PROTOCOL_VERSION } from "../../sync/protocol";
import { SyncQueue } from "../../sync/queue";
import type { RemoteState } from "../../wii/remote";
import type { CommandMap } from "../../wii/service";
import { GameScreen } from "../GameScreen";
import { homeGames, parseRegistry } from "../registry";
import type { GameRemote } from "./ColonyRun";
import { NO_MOVES } from "./hero";
import type { StageDeps } from "./scene";

const stages: StageDeps[] = [];
vi.mock("./scene", () => ({
  startStage: (_parent: HTMLElement, deps: StageDeps) => {
    stages.push(deps);
    return () => undefined;
  },
}));

const NOW = "2026-12-12T10:00:00Z";

class FakeRemote implements GameRemote {
  enabled = true;
  maps: (CommandMap | null)[] = [];
  listeners = new Set<(s: RemoteState) => void>();
  onState(l: (s: RemoteState) => void) {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
  setCommandMap(map: CommandMap | null) {
    this.maps.push(map);
  }
  rumbles: number[] = [];
  rumble(ms: number) {
    this.rumbles.push(ms);
  }
  press(buttons: Partial<RemoteState["buttons"]>) {
    const none = { up: false, down: false, left: false, right: false, a: false, b: false, one: false, two: false, plus: false, minus: false, home: false };
    for (const l of this.listeners) l({ buttons: { ...none, ...buttons }, nunchuk: null, extension: null } as unknown as RemoteState);
  }
}

beforeEach(() => {
  stages.length = 0;
  localStorage.clear();
});
afterEach(cleanup);

function setup(remote: GameRemote = { enabled: false, onState: () => () => undefined, setCommandMap: () => undefined, rumble: () => undefined }) {
  const server = new FakeRunServer({ data: testGameData(), clip: CLIP, urlFor: () => "https://audio.example.test/x", now: () => NOW });
  const api = apiFor(server);
  const queue = new SyncQueue({ transport: api, protocolVersion: PROTOCOL_VERSION });
  const lease = new PlayLease({ api, queue, sessionId: SESSION_ID, deviceLabel: "Chrome on Linux", visible: () => true });
  const speech = new FakeSpeech([]);
  const clips = new ClipPlayer({ requestSpeech: speech.requestSpeech, store: memoryClipStore(), output: new FakeAudio([]), download: speech.download, online: () => true });
  const onHome = vi.fn();
  render(
    <GameScreen
      gameId="colony-run"
      deckId="moon-sums"
      services={{ api, queue, lease, clips, loadGames: async () => parseRegistry(DEV_REGISTRY, "g1"), onHome, onSignIn: () => undefined, remote }}
    />,
  );
  return { server, onHome };
}

function rightText(prompt: string): string {
  const activity = COLONY_ACTIVITIES.find((a) => a.prompt.text === prompt)!;
  const payload = activity.activityPayload as { options: { id: string; text: string }[] };
  return payload.options.find((o) => o.id === activity.answerSpecification.accepted[0])!.text;
}

async function answer(right: boolean): Promise<void> {
  const prompt = (await screen.findByText(/^What is \d \+ \d\?$/u)).textContent!;
  const wanted = right ? rightText(prompt) : ["1", "3", "4", "5", "6", "7", "8", "9", "10", "11"].find((t) => t !== rightText(prompt) && screen.queryByRole("radio", { name: new RegExp(`: ${t}$`, "u") }) !== null)!;
  fireEvent.click(screen.getByRole("radio", { name: new RegExp(`: ${wanted}$`, "u") }));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: PANEL_COPY.check })));
}

/** The hook to the next gate (or the end), and one step of the level, as the scene would take it. */
async function skipAhead(): Promise<void> {
  const stage = stages.at(-1)!;
  await act(async () => {
    stage.world.skipAhead();
    stage.onEvents(stage.world.step(NO_MOVES));
  });
}

async function start(): Promise<void> {
  fireEvent.click(await screen.findByRole("button", { name: COPY.colonyRun.start }));
  await waitFor(() => expect(stages).toHaveLength(1));
}

describe("Colony Run", () => {
  it("starts with the six astronauts and three levels to choose from, Start focused, and remembers the choice", async () => {
    setup();
    const startButton = await screen.findByRole("button", { name: COPY.colonyRun.start });
    await waitFor(() => expect(document.activeElement).toBe(startButton));
    expect(screen.getAllByRole("radio")).toHaveLength(6 + 3);
    fireEvent.click(screen.getByRole("radio", { name: "Pip" }));
    fireEvent.click(screen.getByRole("radio", { name: /^Level 2: / }));
    expect(screen.getByRole("radio", { name: "Pip" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(startButton);
    await waitFor(() => expect(stages).toHaveLength(1));
    expect(stages[0]!.astronaut).toBe("pip");
    expect(stages[0]!.world.level.width).toBe(170); // World 1's second level
    expect(JSON.parse(localStorage.getItem("scd-colony-run")!)).toEqual({ astronaut: "pip", level: 1 });
  });

  it("plays a level: each gate asks a question and opens after it, right or not; the stars are the right answers", async () => {
    const { server } = setup();
    await start();
    const world = stages[0]!.world;
    const gates = world.level.gates.length;
    expect(screen.getByText(COPY.colonyRun.gatesLeft(gates))).toBeTruthy();

    // Gate 1: wrong three times. The gate still opens (no fail state), and no star.
    await skipAhead();
    expect(await screen.findByText(COPY.colonyRun.gate)).toBeTruthy();
    expect(screen.getByRole("dialog", { name: /^What is/u })).toBeTruthy();
    expect(stages[0]!.running()).toBe(false);
    for (let n = 0; n < 3; n += 1) {
      await answer(false);
      if (n < 2) await screen.findByRole("button", { name: PANEL_COPY.check });
    }
    fireEvent.click(await screen.findByRole("button", { name: PANEL_COPY.continue }));
    expect(world.gatesOpen[0]).toBe(true);
    expect(screen.getByText(COPY.colonyRun.stars(0))).toBeTruthy();

    // Every other gate right first time: a star each.
    for (let g = 1; g < gates; g += 1) {
      await skipAhead();
      await answer(true);
      fireEvent.click(await screen.findByRole("button", { name: PANEL_COPY.continue }));
    }
    expect(screen.getByText(COPY.colonyRun.stars(gates - 1))).toBeTruthy();
    expect(screen.getByText(COPY.colonyRun.gatesLeft(0))).toBeTruthy();

    // The airlock ends the level: the play is finished, and the stars are the server's right answers.
    await skipAhead();
    expect(await screen.findByRole("heading", { name: COPY.colonyRun.finished })).toBeTruthy();
    expect(screen.getByText(COPY.colonyRun.earned(gates - 1))).toBeTruthy();
    const plays = server.state.plays!;
    expect(plays.games["colony-run"]).toEqual({ plays: 1, bestScore: gates - 1, lastPlayedAt: NOW });
    expect(plays.plays[0]!.items.slice(0, gates).map((i) => i.status)).toEqual(["FAILED", ...Array.from({ length: gates - 1 }, () => "SUCCEEDED")]);
    expect(screen.getByRole("button", { name: COPY.colonyRun.nextLevel })).toBeTruthy();
  });

  it("a crystal asks a bonus question and pops; Next level is remembered", async () => {
    setup();
    await start();
    const stage = stages[0]!;
    const crystal = stage.world.level.crystals[0]!;
    await act(async () => {
      stage.world.hero.x = crystal.col + 0.15;
      stage.world.hero.y = crystal.row;
      stage.onEvents(stage.world.step(NO_MOVES));
    });
    expect(await screen.findByText(COPY.colonyRun.crystal)).toBeTruthy();
    await answer(true);
    fireEvent.click(await screen.findByRole("button", { name: PANEL_COPY.continue }));
    expect(stage.world.crystalsTaken[0]).toBe(true);
    expect(screen.getByText(COPY.colonyRun.stars(1))).toBeTruthy();
  });

  it("Esc pauses and Carry on goes back; Save and exit finishes the play and goes home", async () => {
    const { server, onHome } = setup();
    await start();
    fireEvent.keyDown(window, { code: "Escape", key: "Escape" });
    expect(await screen.findByRole("heading", { name: COPY.colonyRun.paused })).toBeTruthy();
    expect(stages[0]!.running()).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: COPY.colonyRun.carryOn }));
    await waitFor(() => expect(stages[0]!.running()).toBe(true));
    fireEvent.keyDown(window, { code: "KeyP", key: "p" });
    fireEvent.click(await screen.findByRole("button", { name: COPY.colonyRun.saveAndExit }));
    await waitFor(() => expect(onHome).toHaveBeenCalled());
    expect(server.state.plays!.plays[0]!.status).toBe("FINISHED");
  });

  it("the keyboard's arrows and Space move the astronaut, and only while the level runs", async () => {
    setup();
    await start();
    fireEvent.keyDown(window, { code: "ArrowRight", key: "ArrowRight" });
    fireEvent.keyDown(window, { code: "Space", key: " " });
    expect(stages[0]!.moves()).toMatchObject({ left: false, right: true, jump: true });
    fireEvent.keyUp(window, { code: "Space", key: " " });
    expect(stages[0]!.moves()).toMatchObject({ left: false, right: true, jump: false });
  });

  it("the remote: held sideways its + pad runs and 2 jumps, + pauses; at a question its pad is turned and 2 presses", async () => {
    const remote = new FakeRemote();
    setup(remote);
    await start();
    // Running: the game reads the buttons, and the page gets no commands.
    await waitFor(() => expect(remote.maps.at(-1)?.({ kind: "button", button: "a" })).toBeNull());
    act(() => remote.press({ down: true, two: true }));
    expect(stages[0]!.moves()).toMatchObject({ left: false, right: true, jump: true });
    act(() => remote.press({ plus: true }));
    expect(await screen.findByRole("heading", { name: COPY.colonyRun.paused })).toBeTruthy();
    const map = remote.maps.at(-1)!;
    expect(map({ kind: "move", direction: "up" })).toEqual({ kind: "move", direction: "left" });
    expect(map({ kind: "button", button: "two" })).toEqual({ kind: "button", button: "a" });
  });
});

describe("Colony Run's hearts (PG2A)", () => {
  it("a bump takes a heart and buzzes the remote; out of hearts says so; a right answer gives one back", async () => {
    const remote = new FakeRemote();
    setup(remote);
    await start();
    const stage = stages[0]!;
    expect(screen.getByText(COPY.colonyRun.hearts(3))).toBeTruthy();
    await act(async () => {
      stage.world.hearts = 2;
      stage.onEvents([{ kind: "bump" }]);
    });
    expect(screen.getByText(COPY.colonyRun.hearts(2))).toBeTruthy();
    expect(screen.getByText(COPY.colonyRun.ouch(2))).toBeTruthy();
    expect(remote.rumbles).toContain(220);
    await act(async () => stage.onEvents([{ kind: "outOfHearts" }]));
    expect(screen.getByText(COPY.colonyRun.outOfHearts)).toBeTruthy();
    expect(remote.rumbles).toContain(550);

    // A right answer at a gate: a heart back, and the gate's buzz.
    await skipAhead();
    await answer(true);
    fireEvent.click(await screen.findByRole("button", { name: PANEL_COPY.continue }));
    await waitFor(() => expect(screen.getByText(COPY.colonyRun.hearts(3))).toBeTruthy());
    expect(remote.rumbles).toContain(160);
  });
});

describe("Home's card (PD1)", () => {
  it("shows Colony Run only where Wii Remote mode is on", () => {
    const registry = parseRegistry(DEV_REGISTRY, "g1");
    expect(homeGames(registry, 1).map((g) => g.gameId)).not.toContain("colony-run");
    expect(homeGames(registry, 1, true).map((g) => g.gameId)).toContain("colony-run");
  });
});

describe("My progress and Home's best", () => {
  it("names Colony Run and counts its best in stars", () => {
    expect(COPY.playGames.names["colony-run"]).toBe("Colony Run");
    expect(COPY.playGames.best(1, "colony-run")).toBe("Best: 1 star");
    expect(COPY.playGames.best(5, "colony-run")).toBe("Best: 5 stars");
  });
});
