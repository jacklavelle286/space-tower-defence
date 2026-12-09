// @vitest-environment jsdom
// Admin → Levels (Gate M, LD3): New level from a template, Upload level file, Delete with a confirm; LD18: Make it all
// for me (the default "Start from"), with the challenge maker run in a fake worker that does the real work at once.
import { makeChallenge, parseRuleset } from "@scd/game-core";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearFlash, peekFlash } from "../flash";
import { FakeAdminApi } from "../testing/fakeApi";
import { newBossFields, rulesetBoss } from "./bosses/bossForm";
import { currentRulesetRaw, levelFileDownload, mergedLevel, newLevel, resetLiveBase, setLiveRuleset } from "./levelFile";
import type { CurveWorker } from "./curves/measure";
import type { ChallengeReply, ChallengeRequest, ChallengeWorker } from "./maker/challenges";
import { LevelListPage, slugOf } from "./LevelListPage";
import { renderWithToasts } from "../testing/toasts";
import { currentToasts } from "../ui/toast";

/** challenges.worker.ts, run in this thread. */
function challengeWorker(): ChallengeWorker {
  const worker: ChallengeWorker = {
    onmessage: null,
    terminate: vi.fn(),
    postMessage: (r: ChallengeRequest) => {
      const made = makeChallenge(parseRuleset(r.ruleset), mergedLevel(r.level, r.base), r.plan, { seed: r.seed, levelId: r.level.levelId, ownsCampaign: r.ownsCampaign, index: r.index });
      queueMicrotask(() => worker.onmessage?.({ data: { type: "done", made } } as MessageEvent<ChallengeReply>));
    },
  };
  return worker;
}

let fake: FakeAdminApi;
beforeEach(() => {
  fake = new FakeAdminApi();
  clearFlash();
});
afterEach(() => {
  cleanup();
  resetLiveBase();
});

describe("LevelListPage (Maps, LD22)", () => {
  it("suggests a map ID from the name: a letter first", () => {
    expect(slugOf("Blob Rush!")).toBe("blob-rush");
    expect(slugOf("3 Moons")).toBe("moons");
    expect(slugOf("  ")).toBe("");
  });

  it("makes an editable copy of Moonbeam Colony: an ordinary map with its 50 waves, opened in the editor", async () => {
    const navigate = vi.fn();
    renderWithToasts(<LevelListPage api={fake.api} navigate={navigate} />);
    await screen.findByText("No maps of your own yet.");
    fireEvent.click(screen.getByRole("button", { name: "Make an editable copy" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("#levels/moonbeam-colony"));
    const stored = fake.levels.get("moonbeam-colony");
    expect(stored?.planetId).toBe("moonbeam-colony"); // its own map, not the built-in one
    expect(stored?.level.name).toBe("Moonbeam Colony");
    expect(stored?.level.waves).toHaveLength(50);
    expect(peekFlash()).toContain("take the built-in Moonbeam Colony off Home");
  });

  it("takes Moonbeam Colony off Home after a confirm, then no longer lists it; a map taken off Home can be put back (R71)", async () => {
    renderWithToasts(<LevelListPage api={fake.api} navigate={vi.fn()} />);
    await screen.findByText("No maps of your own yet.");
    const row = () => screen.getByText("Moonbeam Colony").closest("tr")!;
    expect(within(row()).queryByRole("button", { name: "Take off Home…" })).toBeNull(); // the only map on Home
    cleanup();

    fake.planets.set("ice-colony", { planetId: "ice-colony", name: "Ice colony", status: "RELEASED", order: 1, liveVersion: "ice-colony-a1" });
    renderWithToasts(<LevelListPage api={fake.api} navigate={vi.fn()} />);
    await waitFor(() => expect(within(row()).getByRole("button", { name: "Take off Home…" })).toBeTruthy());
    fireEvent.click(within(row()).getByRole("button", { name: "Take off Home…" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("Games already started on it stay in Saved games");
    expect(fake.callsNamed("hidePlanet")).toHaveLength(0); // nothing before the confirm
    fireEvent.click(within(dialog).getByRole("button", { name: "Take it off Home" }));
    await screen.findByText("Moonbeam Colony is off Home. Games already started on it can still be finished.");
    expect(fake.callsNamed("hidePlanet")[0]?.args).toEqual(["luna-1"]);
    await waitFor(() => expect(screen.queryByText("Moonbeam Colony")).toBeNull());
  });

  it("makes a map from a template: its own planet, with the Moon's 50 waves, then opens it", async () => {
    const navigate = vi.fn();
    renderWithToasts(<LevelListPage api={fake.api} navigate={navigate} />);
    await screen.findByText("No maps of your own yet.");
    // The built-in map is listed first, read-only (owner 2026-12-06: it looked missing).
    const moonbeam = screen.getByText("Moonbeam Colony").closest("tr")!;
    expect(moonbeam.textContent).toContain("built in");
    expect(moonbeam.textContent).toContain("On Home");
    expect(moonbeam.querySelector("a")).toBeNull(); // not edited in place
    expect([...moonbeam.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Make an editable copy"]); // the only map on Home stays
    expect(document.body.textContent).not.toMatch(/the Moon/u); // owner 2026-12-06: no Moon on this page
    expect(screen.queryByLabelText(/^Planet/u)).toBeNull();
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: "Blob Rush" } });
    fireEvent.change(screen.getByLabelText(/Start from/), { target: { value: "zigzag" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("#levels/blob-rush"));
    const stored = fake.levels.get("blob-rush");
    expect(stored?.planetId).toBe("blob-rush");
    expect(stored?.level.map.pads[0]?.id).toBe("blob-rush-p01");
    expect(stored?.level.waves).toHaveLength(50);
    expect(fake.planets.get("blob-rush")).toMatchObject({ name: "Blob Rush", status: "DRAFT" });
  });

  it("lists maps with where they are for children, and turns every older Moon level into a map in one go", async () => {
    fake.planets.set("ice-world", { planetId: "ice-world", name: "Ice World", status: "RELEASED", artSet: "moon" });
    await fake.api.createLevel(newLevel("ice-world", "Ice World", "moonbeam-campaign"), "ice-world");
    await fake.api.createLevel(newLevel("lava", "Lava", "moonbeam-campaign")); // on the Moon, published
    const lava = fake.levels.get("lava");
    if (lava !== undefined) lava.versions = [{ campaignVersion: "luna-1-a1", draftRevision: 0, sourceVersion: "luna-1-c2", publishedAt: "2026-11-19T02:13:19Z", by: "op" }];
    await fake.api.createLevel(newLevel("frost", "Frost", "blank")); // on the Moon, a draft
    renderWithToasts(<LevelListPage api={fake.api} navigate={vi.fn()} />);
    const maps = await screen.findByRole("region", { name: "Maps" });
    const iceRow = (await within(maps).findByRole("link", { name: "Ice World" })).closest("tr") as HTMLElement;
    await within(iceRow).findByText("On Home");
    expect(screen.queryByText(/Older levels on the Moon/u)).toBeNull(); // no planet section (owner 2026-12-05)
    expect(within(maps).queryByRole("link", { name: "Lava" })).toBeNull();
    expect(screen.getByText(/2 older levels are not maps yet/u)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Turn them into maps…" }));
    const dialog = screen.getByRole("dialog", { name: "Turn 2 older levels into maps?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Turn them into maps" }));
    await waitFor(() => expect(currentToasts().map((t) => t.text).join(" ")).toMatch(/^2 older levels are maps now/u));
    expect(fake.levels.get("frost")?.planetId).toBe("frost"); // the draft moved
    expect(fake.levels.get("lava")?.planetId).toBe("luna-1"); // the published one stays for saved games...
    expect(fake.levels.get("lava-map")?.planetId).toBe("lava-map"); // ...and its copy is the map
    expect(fake.levels.get("lava-map")?.level.waves).toHaveLength(50);
    expect(await within(maps).findByRole("link", { name: "Frost" })).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(/from before maps/u)).toBeNull()); // nothing left on the Moon to show
  });

  it("says when the ID is taken, by a map or by the planet underneath one", async () => {
    fake.planets.set("blob-rush", { planetId: "blob-rush", name: "Old", status: "DRAFT", artSet: "moon" });
    await fake.api.createLevel(newLevel("blob-rush", "Old", "blank"), "blob-rush");
    fake.planets.set("fire-pit", { planetId: "fire-pit", name: "Fire Pit", status: "RELEASED", artSet: "moon" });
    renderWithToasts(<LevelListPage api={fake.api} navigate={vi.fn()} />);
    await screen.findByRole("link", { name: "Old" });
    fireEvent.change(screen.getByLabelText(/Start from/), { target: { value: "blank" } });
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: "Blob Rush" } });
    expect(screen.getByText(/That ID is taken/u)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Create" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: "Fire Pit" } });
    await waitFor(() => expect(screen.getByText(/That ID is taken/u)).toBeTruthy());
  });

  it("makes a whole map with one button: map, its 50 waves and its challenges", { timeout: 60_000 }, async () => {
    const navigate = vi.fn();
    renderWithToasts(<LevelListPage api={fake.api} navigate={navigate} maker={{ firstSeed: 4, workers: { challenge: challengeWorker } }} />);
    await screen.findByText("No maps of your own yet.");
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: "Fire Pit" } });
    expect(screen.queryByLabelText(/The 50 campaign waves/u)).toBeNull();
    fireEvent.click(screen.getByLabelText(/Tune the waves/u));
    fireEvent.change(screen.getByLabelText("Challenges"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Make the map" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("#levels/fire-pit"), { timeout: 30_000 });
    const stored = fake.levels.get("fire-pit");
    expect(stored?.planetId).toBe("fire-pit");
    expect(stored?.level.waves).toHaveLength(50);
    expect(stored?.level.waveSets["campaign"]?.mapId).toBe("fire-pit");
    expect(Object.keys(stored?.level.waveSets ?? {}).filter((k) => k !== "campaign")).toHaveLength(1);
    expect(peekFlash()).toMatch(/^Map 4: .* Challenges: .+\.$/u);
  });

  it("one click uses my boss for the wave it was made for and one of my backgrounds (AB5)", { timeout: 60_000 }, async () => {
    const raw = currentRulesetRaw() as { bosses: Record<string, unknown> };
    const fields = { ...newBossFields("Grumble"), hp: 300 };
    const live = { ...raw, bosses: { ...raw.bosses, grumble: rulesetBoss(fields) } };
    setLiveRuleset(live);
    fake.gameData.ruleset = live;
    fake.bosses.set("grumble", { ...fields, bossId: "grumble", wave: 30, onDefeatRelease: [], art: [[], []], status: "PUBLISHED" });
    const hills = fake.seedPicture("Red hills", "APPROVED", "UPLOAD", "background");
    const navigate = vi.fn();
    renderWithToasts(<LevelListPage api={fake.api} navigate={navigate} maker={{ firstSeed: 4, workers: { challenge: challengeWorker } }} />);
    await screen.findByText("No maps of your own yet.");
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: "Boss Hill" } });
    fireEvent.click(screen.getByLabelText(/Tune the waves/u));
    fireEvent.change(screen.getByLabelText("Challenges"), { target: { value: "0" } });
    expect(await screen.findByText("Bosses and backdrop")).toBeTruthy();
    expect((screen.getByLabelText(/^Wave 30/u) as HTMLSelectElement).value).toBe("auto");
    expect((screen.getByLabelText(/^Wave 10/u) as HTMLSelectElement).value).toBe("built-in"); // none of mine for wave 10
    fireEvent.click(screen.getByRole("button", { name: "Make the map" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("#levels/boss-hill"), { timeout: 30_000 });
    const level = fake.levels.get("boss-hill")!.level;
    const bossAt = (wave: number) => level.waves?.find((w) => w.wave === wave)?.groups.find((g) => g.type.startsWith("boss") || g.type === "grumble")?.type;
    expect([10, 20, 30, 40, 50].map(bossAt)).toEqual(["boss1", "boss2", "grumble", "boss4", "boss5"]);
    expect(level.map.art.backdrop).toBe(hills.id);
    expect(peekFlash()).toMatch(/Bosses: King Wobble, Captain Clank, Grumble \(yours\), The Mothership, The Great Glorp\..* Backdrop: Red hills\.$/u);
  });

  it("one click puts my astronaut in place of the built-in one it plays like (AS4)", { timeout: 60_000 }, async () => {
    const raw = currentRulesetRaw() as { classes: Record<string, Record<string, unknown>> };
    const live = { ...raw, classes: { ...raw.classes, gizmo: { ...raw.classes["juno"], name: "Gizmo", role: "Fizz Engineer" } } };
    setLiveRuleset(live);
    fake.gameData.ruleset = live;
    const navigate = vi.fn();
    renderWithToasts(<LevelListPage api={fake.api} navigate={navigate} maker={{ firstSeed: 4, workers: { challenge: challengeWorker } }} />);
    await screen.findByText("No maps of your own yet.");
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: "Fizz Hill" } });
    fireEvent.click(screen.getByLabelText(/Tune the waves/u));
    fireEvent.change(screen.getByLabelText("Challenges"), { target: { value: "1" } });
    expect(await screen.findByText("Bosses, astronauts and backdrop")).toBeTruthy();
    expect((screen.getByLabelText(/^In place of Juno/u) as HTMLSelectElement).value).toBe("auto");
    expect((screen.getByLabelText(/^In place of Pip/u) as HTMLSelectElement).value).toBe("built-in"); // none of mine plays like Pip
    fireEvent.click(screen.getByRole("button", { name: "Make the map" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("#levels/fizz-hill"), { timeout: 30_000 });
    const level = fake.levels.get("fizz-hill")!.level;
    expect(level.waveSets["campaign"]?.classes).toEqual(["nova", "pip", "gizmo", "orion", "mira", "sol"]);
    // A challenge offers only the campaign's astronauts.
    for (const [id, set] of Object.entries(level.waveSets)) {
      if (id !== "campaign") expect(set.classes.every((c) => level.waveSets["campaign"]?.classes.includes(c))).toBe(true);
    }
    expect(peekFlash()).toMatch(/Your astronauts: Gizmo \(in place of Juno\)\./u);
  });

  it("Stop while tuning makes no map", async () => {
    const hold = (): CurveWorker => ({ onmessage: null, terminate: vi.fn(), postMessage: () => undefined });
    renderWithToasts(<LevelListPage api={fake.api} navigate={vi.fn()} maker={{ firstSeed: 4, workers: { curve: hold, challenge: challengeWorker } }} />);
    await screen.findByText("No maps of your own yet.");
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: "Halted" } });
    fireEvent.click(screen.getByRole("button", { name: "Make the map" }));
    fireEvent.click(await screen.findByRole("button", { name: "Stop" }));
    expect(await screen.findByText("Stopped: no map was made.")).toBeTruthy();
    expect(fake.levels.has("halted")).toBe(false);
    expect(fake.planets.has("halted")).toBe(false);
  });

  it("uploads a level file as a map, and refuses one that is not", async () => {
    const navigate = vi.fn();
    renderWithToasts(<LevelListPage api={fake.api} navigate={navigate} />);
    const input = await screen.findByLabelText(/Upload level file/);
    const good = levelFileDownload(newLevel("kept", "Kept", "u-bends"));
    fireEvent.change(input, { target: { files: [new File([good.text], good.name, { type: "application/json" })] } });
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("#levels/kept"));
    expect(fake.levels.get("kept")?.planetId).toBe("kept");
    fireEvent.change(input, { target: { files: [new File(["{}"], "x.json")] } });
    expect(await screen.findByText(/That file cannot be used: This is not a level file/)).toBeTruthy();
  });

  it("deletes a draft after the confirm", async () => {
    fake.planets.set("gone", { planetId: "gone", name: "Gone", status: "DRAFT", artSet: "moon" });
    await fake.api.createLevel(newLevel("gone", "Gone", "blank"), "gone");
    renderWithToasts(<LevelListPage api={fake.api} navigate={vi.fn()} />);
    await screen.findByRole("link", { name: "Gone" });
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = screen.getByRole("dialog", { name: "Delete gone?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(fake.levels.has("gone")).toBe(false));
  });
});
