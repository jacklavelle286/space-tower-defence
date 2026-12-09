// @vitest-environment jsdom
// Admin → Aliens → Bosses (Stage AB, AB4; ADR-0057): make a boss inside LIMITS.bossMaker, shape its phases, check it is
// fair with the boss trial, draw phase 1 and redraw later phases from it, save each walk as six approved Boss pictures,
// and publish with the three hand ticks; a refusal shows the publisher's trial.
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { BossFields } from "../../api";
import { FakeAdminApi } from "../../testing/fakeApi";
import type { WalkTools } from "../aliens/walk";
import { BossesPage } from "./BossesPage";
import { newBossFields } from "./bossForm";
import { inlineTrialWorker } from "./trialRun";
import { renderWithToasts } from "../../testing/toasts";

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><g id="alien"><g id="leg-front"><path d="M150 220 L150 250"/></g><circle cx="128" cy="170" r="70"/></g></svg>';
const tools: WalkTools = {
  outline: async () => [[100, 58, 198], [250, 58, 198]],
  render: async (svg) => new Blob([`${svg}${Math.random()}`], { type: "image/png" }),
};
const JOB = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

/** A boss for wave 10 as gentle as King Wobble, so its trial is quick (two runs of ten waves). */
const GENTLE: BossFields = { ...newBossFields("Grumble"), wave: 10, hp: 450, speed: 0.5, leak: 8, bounty: 50 };

let fake: FakeAdminApi;
let ids = 0;
beforeEach(() => {
  fake = new FakeAdminApi();
  ids = 0;
});
afterEach(cleanup);

const page = () =>
  renderWithToasts(<BossesPage api={fake.api} walkTools={tools} delay={() => 0} newJobId={() => JOB((ids += 1))} preview={() => "blob:frame"} trialWorker={inlineTrialWorker} />);

const walk = (name: string) => Array.from({ length: 6 }, (_, i) => fake.seedPicture(`${name} walk ${i + 1}`, "APPROVED", "UPLOAD", "boss").id);

describe("BossesPage", () => {
  it("lists the game's bosses and makes a boss for the wave picked", async () => {
    page();
    expect(await screen.findByText(/King Wobble/u)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Name/u), { target: { value: "Grumble" } });
    expect((screen.getByLabelText(/^ID/u) as HTMLInputElement).value).toBe("grumble");
    fireEvent.change(screen.getAllByLabelText(/^For/u)[0]!, { target: { value: "20" } });
    fireEvent.click(screen.getByRole("button", { name: "Make boss" }));
    await screen.findByText(/Grumble made/u);
    expect(fake.bosses.get("grumble")).toMatchObject({ name: "Grumble", wave: 20, status: "DRAFT", art: [[], []] });
    expect(await screen.findAllByText(/needs a walk for every phase/u)).toHaveLength(2); // the list and the open editor
  });

  it("refuses an ID the game already has", async () => {
    page();
    await screen.findByText(/King Wobble/u);
    fireEvent.change(screen.getByLabelText(/^Name/u), { target: { value: "Boss1" } });
    expect(screen.getByText(/already has an alien or boss with this ID/u)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Make boss" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("adds phases, says each in words, shows problems and saves", async () => {
    await fake.api.createBoss({ ...GENTLE, bossId: "grumble" });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Open" }));
    fireEvent.click(screen.getByRole("button", { name: "Add a phase" }));
    expect(screen.getByText(/^Phase 3, Phase 30: at 30% health/u)).toBeTruthy();
    const starts = screen.getAllByLabelText("Starts at health %") as HTMLInputElement[];
    fireEvent.change(starts[0]!, { target: { value: "20" } }); // phase 2 (phase 1 always starts at 100%)
    expect(screen.getByText("Phase 3 must start lower than phase 2 (20%).")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Check it is fair" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(starts[0]!, { target: { value: "60" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Release aliens" })[1]!); // phase 3 (phase 1 releases nothing)
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Saved.");
    const saved = fake.bosses.get("grumble")!;
    expect(saved.phases.map((p) => p.fromPct)).toEqual([100, 60, 30]);
    expect(saved.phases[2]?.onEnter?.release).toHaveLength(1);
    expect(saved.art).toEqual([[], [], []]);
  });

  it("checks a gentle boss is fair in its own wave", async () => {
    await fake.api.createBoss({ ...GENTLE, bossId: "grumble" });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Open" }));
    fireEvent.click(screen.getByRole("button", { name: "Check it is fair" }));
        expect(await screen.findByText("Fair: it can be published.", {}, { timeout: 60_000 })).toBeTruthy();
    expect(screen.getByText(/With every astronaut: room \+\d+%/u)).toBeTruthy();
    expect(screen.getByText(/With no Pip: room/u)).toBeTruthy();
  }, 90_000);

  it("draws phase 1, redraws phase 2 from it, and saves each walk as six Boss pictures", async () => {
    await fake.api.createBoss({ ...GENTLE, bossId: "grumble" });
    fake.nextJobScripts.push([{ state: "DRAWING", phase: "drawing" }, { state: "READY", svg: SVG }], [{ state: "READY", svg: SVG }]);
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Open" }));
    expect((screen.getByRole("button", { name: "Redraw from phase 1" }) as HTMLButtonElement).disabled).toBe(true); // no change words yet

    fireEvent.change(screen.getByLabelText(/Describe the boss to draw/u), { target: { value: "a huge round purple alien with a crown" } });
    fireEvent.click(screen.getByRole("button", { name: "Draw it" }));
    const use1 = await screen.findByRole("button", { name: "Use this walk for phase 1" });
    expect(fake.calls.find((c) => c.name === "startPictureJob")?.args[0]).toMatchObject({ jobId: JOB(1), kind: "boss" });
    expect((use1 as HTMLButtonElement).disabled).toBe(true); // the checklist first
    const made = use1.closest(".alien-made") as HTMLElement;
    for (const label of [/No letters, numbers or words/u, /Big and silly/u, /Nothing is cut off/u]) fireEvent.click(within(made).getByLabelText(label));
    fireEvent.click(use1);
    await screen.findByText("Phase 1's walk is saved.");
    const first = fake.bosses.get("grumble")!.art[0]!;
    expect(first).toHaveLength(6);
    expect(first.every((id) => fake.pictures.get(id)?.state === "APPROVED" && fake.pictures.get(id)?.kind === "boss")).toBe(true);
    const saves = fake.calls.filter((c) => c.name === "createPicture").map((c) => c.args[0] as Record<string, unknown>);
    expect(saves[0]).toMatchObject({ source: "GENERATED", jobId: JOB(1), name: "Grumble phase 1 walk 1" });
    expect(saves.slice(1).every((s) => s["source"] === "UPLOAD" && s["kind"] === "boss")).toBe(true);

    // Phase 2 is redrawn from phase 1's drawing job (found from its saved walk's first frame) with the change note.
    fireEvent.change(await screen.findByLabelText(/What changes from phase 1/u), { target: { value: "its crown falls off and it turns red" } });
    fireEvent.click(screen.getByRole("button", { name: "Redraw from phase 1" }));
    const use2 = await screen.findByRole("button", { name: "Use this walk for phase 2" });
    expect(fake.calls.filter((c) => c.name === "startPictureJob")[1]?.args[0]).toMatchObject({
      jobId: JOB(2),
      kind: "boss",
      previousJobId: JOB(1),
      change: "its crown falls off and it turns red",
    });
    const made2 = use2.closest(".alien-made") as HTMLElement;
    for (const label of [/No letters, numbers or words/u, /Big and silly/u, /Nothing is cut off/u]) fireEvent.click(within(made2).getByLabelText(label));
    fireEvent.click(use2);
    await screen.findByText("Phase 2's walk is saved.");
    expect(fake.bosses.get("grumble")!.art.map((w) => w.length)).toEqual([6, 6]);
    expect(fake.bosses.get("grumble")!.art[0]).toEqual(first);
  });

  it("publishes a finished draft after the three ticks", async () => {
    await fake.api.createBoss({ ...GENTLE, bossId: "grumble" });
    fake.bosses.get("grumble")!.art = [walk("Grumble 1"), walk("Grumble 2")];
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Open" }));
    const publish = screen.getByRole("button", { name: "Publish" }) as HTMLButtonElement;
    expect(publish.disabled).toBe(true);
    for (const label of [/Big and silly, never scary, for ages/u, /Each phase's walk looks right/u, /The numbers suit/u]) fireEvent.click(screen.getByLabelText(label));
    fireEvent.click(publish);
    await screen.findByText(/Publishing\. The test player tries it first/u);
    expect(fake.calls.find((c) => c.name === "publishBoss")?.args).toEqual(["grumble", { friendly: true, phasesLookRight: true, statsFitTheName: true }]);
    expect(fake.bosses.get("grumble")?.publish?.state).toBe("QUEUED");
  });

  it("shows the publisher's trial when it refuses a boss as too strong", async () => {
    await fake.api.createBoss({ ...GENTLE, bossId: "grumble" });
    const boss = fake.bosses.get("grumble")!;
    boss.art = [walk("Grumble 1"), walk("Grumble 2")];
    const trial = {
      ok: false,
      bossId: "grumble",
      wave: 10,
      replaced: "boss1",
      variants: [
        { without: null, margin: 1.02, needed: 1.1, ok: false },
        { without: "pip", margin: null, needed: 0.9, ok: false },
      ],
    };
    boss.publish = { state: "REFUSED", details: { code: "TOO_STRONG", message: "too strong", details: { trial } } };
    page();
    expect(await screen.findByText(/Not published: it is too strong/u)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(screen.getByText(/With every astronaut: room \+2% \(needs \+10% or more\)/u)).toBeTruthy();
    expect(screen.getByText(/With no Pip: the test player lost before reaching this wave/u)).toBeTruthy();
    expect(screen.getByText(/^Too strong: make it weaker/u)).toBeTruthy();
  });
});
