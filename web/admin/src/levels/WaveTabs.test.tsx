// @vitest-environment jsdom
// The Waves and Wave sets tabs (Gate M, LD4): a challenge built and saved, its problems shown on its card; keyframes
// filled in, a wave varied and kept, and undo across tabs.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeAdminApi } from "../testing/fakeApi";
import { LevelEditor } from "./LevelEditor";
import { currentRulesetRaw, newLevel, resetLiveBase, setLiveRuleset } from "./levelFile";

let fake: FakeAdminApi;
beforeEach(() => {
  fake = new FakeAdminApi();
  window.sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  resetLiveBase();
});

async function open(templateId: string, levelId = "zig") {
  await fake.api.createLevel(newLevel(levelId, "Zig", templateId));
  render(<LevelEditor api={fake.api} levelId={levelId} />);
  await screen.findByRole("application");
}

describe("Wave sets tab", () => {
  it("adds a challenge, shows its problems on its card, and saves it", async () => {
    await open("zigzag");
    fireEvent.click(screen.getByRole("tab", { name: "Wave sets" }));
    fireEvent.change(screen.getByLabelText("New challenge name"), { target: { value: "Blob Rush" } });
    fireEvent.click(screen.getByRole("button", { name: "Add challenge" }));
    const card = screen.getByRole("group", { name: /Challenge Blob Rush/ });
    // Down to one wave: the challenge-length rule lands on this card.
    fireEvent.click(within(card).getByRole("button", { name: "Remove 2" }));
    expect(within(card).getByText(/A challenge has 2 to 8 waves/)).toBeTruthy();
    fireEvent.click(within(card).getByRole("button", { name: "Add wave" }));
    expect(within(card).queryByText(/A challenge has 2 to 8 waves/)).toBeNull();
    // A preset Nova on the first open pad.
    fireEvent.change(within(card).getByLabelText("Preset pad"), { target: { value: "zig-p01" } });
    fireEvent.click(within(card).getByRole("button", { name: "Add preset" }));
    expect(within(card).getByText(/Pad 1: Nova level 1/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(fake.levels.get("zig")?.draftRevision).toBe(1));
    const set = fake.levels.get("zig")?.level.waveSets["zig-blob-rush"];
    expect(set?.waves).toEqual([1, 1]);
    expect(set?.presetPlacements).toEqual([{ padId: "zig-p01", classId: "nova", level: 1, targeting: "FRONT" }]);
  });
});

describe("Wave sets tab: the campaign's astronauts (AS4)", () => {
  it("offers my published astronauts as (yours), always Nova, at most six, each with its own letter", async () => {
    const raw = currentRulesetRaw() as { classes: Record<string, Record<string, unknown>> };
    const copy = (from: string, name: string) => ({ ...raw.classes[from], name, role: "Made for a test" });
    const live = { ...raw, classes: { ...raw.classes, gizmo: copy("juno", "Gizmo"), nimbus: copy("nova", "Nimbus") } };
    setLiveRuleset(live);
    fake.gameData.ruleset = live;
    await open("moonbeam-campaign", "moon2");
    fireEvent.click(screen.getByRole("tab", { name: "Wave sets" }));
    const card = screen.getByRole("group", { name: /The campaign/u });
    const picks = within(card).getByRole("group", { name: /Astronauts offered \(6 of at most 6\)/u });
    expect((within(picks).getByLabelText(/^Nova/u) as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(within(picks).getByLabelText(/^Gizmo \(yours\)/u));
    expect(within(card).getByText(/A level offers at most 6 astronauts/u)).toBeTruthy();
    fireEvent.click(within(card).getByLabelText(/^Juno/u));
    expect(within(card).queryByText(/A level offers at most 6 astronauts/u)).toBeNull();
    fireEvent.click(within(card).getByLabelText(/^Pip/u));
    fireEvent.click(within(card).getByLabelText(/^Nimbus \(yours\)/u));
    expect(within(card).getByText(/Two astronauts here start with the same letter/u)).toBeTruthy();
    fireEvent.click(within(card).getByLabelText(/^Nimbus \(yours\)/u));
    fireEvent.click(within(card).getByLabelText(/^Pip/u));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(fake.levels.get("moon2")?.draftRevision).toBe(1));
    expect(fake.levels.get("moon2")?.level.waveSets["campaign"]?.classes).toEqual(["nova", "pip", "gizmo", "orion", "mira", "sol"]); // in unlock order (Gizmo, a copy of Juno, after wave 10)
  });
});

describe("Waves tab", () => {
  it("adds a challenge wave a challenge can play", async () => {
    await open("zigzag");
    fireEvent.click(screen.getByRole("tab", { name: "Waves" }));
    expect(screen.getByText(/does not own the campaign/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("New challenge wave name"), { target: { value: "burst" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    const row = screen.getByRole("group", { name: "zig-burst" });
    fireEvent.change(within(row).getByLabelText("zig-burst, group 1, count"), { target: { value: "20" } });
    expect(within(row).getByText(/20 aliens/)).toBeTruthy();
  });

  it("fills in between keyframes, varies a wave and keeps it, and undo puts it back", async () => {
    await open("moonbeam-campaign", "moon2");
    fireEvent.click(screen.getByRole("tab", { name: "Waves" }));
    const wave = (n: number) => screen.getByRole("group", { name: new RegExp(`^Wave ${n}( \\(boss\\))?$`) });
    const before = () => fake.levels.get("moon2")?.level.waves?.[2];
    fireEvent.click(within(wave(1)).getByLabelText("Keyframe"));
    fireEvent.click(within(wave(5)).getByLabelText("Keyframe"));
    fireEvent.click(screen.getByRole("button", { name: "Fill in between keyframes" }));
    // Wave 3 now lies between waves 1 (6 blobs) and 5: its first group is no longer the authored mites.
    expect(within(wave(3)).getByLabelText<HTMLSelectElement>("Wave 3, group 1, alien").value).toBe("blob");
    fireEvent.click(within(wave(7)).getByRole("button", { name: "Vary" }));
    const preview = screen.getByRole("group", { name: /Wave 7, varied \(seed 7001\)/ });
    fireEvent.click(within(preview).getByRole("button", { name: "Keep" }));
    expect(screen.queryByRole("group", { name: /Wave 7, varied/ })).toBeNull();
    // Undo twice: the Vary, then the fill-in.
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(within(wave(3)).getByLabelText<HTMLSelectElement>("Wave 3, group 1, alien").value).toBe("mite");
    expect(before()?.groups[0]?.type).toBe("mite"); // nothing saved yet
  });

  it("a boss wave keeps one boss: a group changed to a boss is one boss, and no other group offers a second (bug 2026-12-07)", async () => {
    await open("moonbeam-campaign", "moon2");
    fireEvent.click(screen.getByRole("tab", { name: "Waves" }));
    const row = screen.getByRole("group", { name: "Wave 10 (boss)" });
    const select = (j: number) => within(row).getByLabelText<HTMLSelectElement>(`Wave 10 (boss), group ${j}, alien`);
    const count = (j: number) => within(row).getByLabelText<HTMLInputElement>(`Wave 10 (boss), group ${j}, count`);
    const offers = (j: number, id: string) => [...select(j).options].some((o) => o.value === id);
    const groups = within(row).getAllByLabelText(/, alien$/u).length;
    const bossGroup = [...Array(groups).keys()].map((k) => k + 1).find((j) => select(j).value === "boss1");
    if (bossGroup === undefined) throw new Error("wave 10 has King Wobble");
    const other = bossGroup === 1 ? 2 : 1;
    expect(offers(bossGroup, "boss3")).toBe(true); // swap the boss in its own group
    expect(offers(other, "boss3")).toBe(false); // never a second boss
    // With the boss group made an alien, any group can take the boss, and becomes one boss.
    fireEvent.change(select(bossGroup), { target: { value: "blob" } });
    fireEvent.change(count(other), { target: { value: "4" } });
    fireEvent.change(select(other), { target: { value: "boss3" } });
    expect(count(other).value).toBe("1");
    expect(within(row).queryByText(/at most one boss/u)).toBeNull();
    fireEvent.change(count(other), { target: { value: "4" } });
    fireEvent.blur(count(other)); // the box holds what is typed until it is left, then keeps a boss to one
    expect(count(other).value).toBe("1");
  });
});
