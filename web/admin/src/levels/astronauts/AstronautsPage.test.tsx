// @vitest-environment jsdom
// Admin → Aliens → Astronauts (Stage AS, AS3; ADR-0059): make an astronaut as a copy of one of the six, shape its three
// levels inside the bounds from the six (each said in words, with its value for its price), draw level 1 and redraw
// later levels from it, save each level as 8 approved Astronaut pictures (and level 1's two cards), and publish with
// the three hand ticks; a refusal says what was wrong.
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { NewAstronaut } from "../../api";
import { FakeAdminApi } from "../../testing/fakeApi";
import type { WalkTools } from "../aliens/walk";
import { AstronautsPage } from "./AstronautsPage";
import { renderWithToasts } from "../../testing/toasts";

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><g id="star"><g id="arm-front"><path d="M158 148 L188 174"/></g>' +
  '<g id="helmet"><circle id="glass" cx="126" cy="94" r="50"/><g id="head"><circle cx="126" cy="94" r="30"/></g></g></g></svg>';
const tools: WalkTools = {
  outline: async () => [[44, 70, 240], [250, 70, 240]],
  render: async (svg) => new Blob([`${svg}${Math.random()}`], { type: "image/png" }),
};
const JOB = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

const GIZMO: NewAstronaut = {
  astronautId: "gizmo",
  name: "Gizmo",
  role: "Fizz Engineer",
  attack: "blast",
  unlockAfterWave: 10,
  deployCap: 4,
  levels: [
    { cost: 110, range: 2.5, period: 1.8, damage: 16, splashRadius: 1.0 },
    { cost: 130, range: 2.5, period: 1.8, damage: 16, splashRadius: 1.4 },
    { cost: 260, range: 2.5, period: 1.8, damage: 26, splashRadius: 1.4 },
  ],
};

let fake: FakeAdminApi;
let ids = 0;
beforeEach(() => {
  fake = new FakeAdminApi();
  ids = 0;
});
afterEach(cleanup);

const page = () => renderWithToasts(<AstronautsPage api={fake.api} walkTools={tools} delay={() => 0} newJobId={() => JOB((ids += 1))} preview={() => "blob:frame"} />);
const pictures = (name: string, n: number) => Array.from({ length: n }, (_, i) => fake.seedPicture(`${name} ${i + 1}`, "APPROVED", "UPLOAD", "astronaut").id);

describe("AstronautsPage", () => {
  it("lists the game's six and makes an astronaut as a copy of the one picked", async () => {
    page();
    expect(await screen.findByRole("rowheader", { name: /Juno/u })).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Name/u), { target: { value: "Gizmo" } });
    fireEvent.change(screen.getByLabelText(/^Role/u), { target: { value: "Fizz Engineer" } });
    expect((screen.getByLabelText(/^ID/u) as HTMLInputElement).value).toBe("gizmo");
    fireEvent.change(screen.getByLabelText(/Start as a copy of/u), { target: { value: "juno" } });
    fireEvent.click(screen.getByRole("button", { name: "Make astronaut" }));
    await screen.findByText(/Gizmo made/u);
    expect(fake.astronauts.get("gizmo")).toMatchObject({ ...GIZMO, status: "DRAFT", art: [[], [], []], cards: [] });
    expect(await screen.findAllByText(/needs a drawing for every level/u)).toHaveLength(2); // the list and the open editor
    expect(screen.getByText("Level 1 (110 credits): throws a blast 1 tiles wide for 16 every 1.8 s, reaching 2.5 tiles.")).toBeTruthy();
    expect(screen.getByText(/It plays like Juno for the test players/u)).toBeTruthy();
  });

  it("refuses a name whose first letter is a battlefield key, and an ID the game has", async () => {
    page();
    await screen.findByRole("rowheader", { name: /Juno/u });
    fireEvent.change(screen.getByLabelText(/^Name/u), { target: { value: "Rex" } });
    fireEvent.change(screen.getByLabelText(/^Role/u), { target: { value: "Scout" } });
    expect(screen.getByText(/The name starts with a letter, not U, X, T, F, R/u)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Make astronaut" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/^Name/u), { target: { value: "Nova" } });
    expect(screen.getByText(/already has an astronaut with this ID/u)).toBeTruthy();
  });

  it("says a level that is too good in words, and saves a fair change", async () => {
    await fake.api.createAstronaut(GIZMO);
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Open" }));
    const damage = screen.getAllByLabelText("Damage") as HTMLInputElement[];
    fireEvent.change(damage[2]!, { target: { value: "30" } });
    expect(screen.getByText(/^Level 3 is too good for its price: 1\d\d% of the best of the six at level 3/u)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(damage[2]!, { target: { value: "24" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Saved.");
    expect(fake.astronauts.get("gizmo")!.levels[2]).toMatchObject({ damage: 24 });
  });

  it("changes what it does by copying the first of the six that does it", async () => {
    await fake.api.createAstronaut(GIZMO);
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Open" }));
    fireEvent.change(screen.getByLabelText(/What it does/u), { target: { value: "shield" } });
    expect(screen.getByText(/It plays like Mira/u)).toBeTruthy();
    expect(screen.getAllByLabelText("Shield points")).toHaveLength(3);
    expect(screen.getByText(/^Level 1 \(\d+ credits\): adds \d+ to the colony's shield every/u)).toBeTruthy();
  });

  it("draws level 1 (with the cards), redraws level 2 from it, and saves each as approved Astronaut pictures", async () => {
    await fake.api.createAstronaut(GIZMO);
    fake.nextJobScripts.push([{ state: "DRAWING", phase: "drawing" }, { state: "READY", svg: SVG }], [{ state: "READY", svg: SVG }]);
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Open" }));
    fireEvent.change(screen.getByLabelText(/Describe the astronaut to draw/u), { target: { value: "a cheerful astronaut with a fizzing bubble wand" } });
    fireEvent.click(screen.getByRole("button", { name: "Draw it" }));
    const use1 = await screen.findByRole("button", { name: "Use this look for level 1" });
    expect(fake.calls.find((c) => c.name === "startPictureJob")?.args[0]).toMatchObject({ jobId: JOB(1), kind: "astronaut" });
    const made = use1.closest(".alien-made") as HTMLElement;
    expect(within(made).getByAltText("The new locked card")).toBeTruthy();
    expect((use1 as HTMLButtonElement).disabled).toBe(true); // the checklist first
    for (const label of [/No letters, numbers or words/u, /Friendly and cheerful/u, /Nothing is cut off/u]) fireEvent.click(within(made).getByLabelText(label));
    fireEvent.click(use1);
    await screen.findByText("Level 1's look and the shop cards are saved.");
    const saved = fake.astronauts.get("gizmo")!;
    expect(saved.art.map((f) => f.length)).toEqual([8, 0, 0]);
    expect(saved.cards).toHaveLength(2);
    expect([...saved.art[0]!, ...saved.cards].every((id) => fake.pictures.get(id)?.state === "APPROVED" && fake.pictures.get(id)?.kind === "astronaut")).toBe(true);
    const saves = fake.calls.filter((c) => c.name === "createPicture").map((c) => c.args[0] as Record<string, unknown>);
    expect(saves[0]).toMatchObject({ source: "GENERATED", jobId: JOB(1), name: "Gizmo level 1 idle 1" });
    expect(saves[4]).toMatchObject({ source: "UPLOAD", kind: "astronaut", name: "Gizmo level 1 action 1" });
    expect(saves.slice(8).map((s) => s["name"])).toEqual(["Gizmo card", "Gizmo locked card"]);

    fireEvent.change(await screen.findByLabelText(/What changes from level 1/u), { target: { value: "a shinier helmet and a bigger wand" } });
    fireEvent.click(screen.getByRole("button", { name: "Redraw from level 1" }));
    const use2 = await screen.findByRole("button", { name: "Use this look for level 2" });
    expect(fake.calls.filter((c) => c.name === "startPictureJob")[1]?.args[0]).toMatchObject({
      jobId: JOB(2),
      kind: "astronaut",
      previousJobId: JOB(1),
      change: "a shinier helmet and a bigger wand",
    });
    const made2 = use2.closest(".alien-made") as HTMLElement;
    for (const label of [/No letters, numbers or words/u, /Friendly and cheerful/u, /Nothing is cut off/u]) fireEvent.click(within(made2).getByLabelText(label));
    fireEvent.click(use2);
    await screen.findByText("Level 2's look is saved.");
    const after = fake.astronauts.get("gizmo")!;
    expect(after.art.map((f) => f.length)).toEqual([8, 8, 0]);
    expect(after.cards).toEqual(saved.cards); // a later level keeps level 1's cards
  });

  it("publishes a finished draft after the three ticks", async () => {
    await fake.api.createAstronaut(GIZMO);
    const a = fake.astronauts.get("gizmo")!;
    a.art = [pictures("l1", 8), pictures("l2", 8), pictures("l3", 8)];
    a.cards = pictures("card", 2);
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Open" }));
    const publish = screen.getByRole("button", { name: "Publish" }) as HTMLButtonElement;
    expect(publish.disabled).toBe(true);
    for (const label of [/Friendly and cheerful, for ages/u, /Each level looks like the same astronaut/u, /What it does suits/u]) fireEvent.click(screen.getByLabelText(label));
    fireEvent.click(publish);
    await screen.findByText(/^Publishing\. This takes a few seconds/u);
    expect(fake.calls.find((c) => c.name === "publishAstronaut")?.args).toEqual(["gizmo", { friendly: true, levelsLookRight: true, statsFitTheLook: true }]);
    expect(fake.astronauts.get("gizmo")?.publish?.state).toBe("QUEUED");
  });

  it("says why the publisher refused it", async () => {
    await fake.api.createAstronaut(GIZMO);
    fake.astronauts.get("gizmo")!.publish = {
      state: "REFUSED",
      details: { code: "INVALID_ASTRONAUT", message: "not finished", details: { problems: [{ field: "levels[2]", rule: "too_good" }] } },
    };
    page();
    expect(await screen.findByText(/Not published: its fields or drawings are not finished/u)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(screen.getAllByText(/^Level 3 is too good for its price/u).length).toBeGreaterThan(0);
  });
});
