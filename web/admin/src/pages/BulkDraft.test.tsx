// @vitest-environment jsdom
// Draft a whole year (YG3, owner 2026-11-30): every ticked topic drafted two at a time, each draft saved at once as
// an unpublished activity with its own ID, the daily limit stopping the run, and Resume after a reload.
import { TOPICS } from "@scd/shared";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ApiError, type Definition } from "../api";
import { FakeAdminApi } from "../testing/fakeApi";
import { BulkDraft, bestType, needsSound, pairsFor } from "./BulkDraft";

function draft(topicId: string, n: number): Definition {
  const topic = TOPICS.find((t) => t.topicId === topicId)!;
  return {
    schemaVersion: 1,
    activityId: `draft-${n}`,
    title: `${topic.title} ${n}`,
    subject: topic.subject,
    topicId,
    minAge: 9,
    maxAge: 9,
    rewardCategory: "BOTH",
    interactionType: "MULTIPLE_CHOICE",
    authoringMode: "FIXED",
    audioRequirement: "NONE",
    prompt: { text: `Question ${n}?` },
    visualAssetReferences: [],
    activityPayload: { optionStyle: "TEXT", options: [{ id: "a", text: "w" }, { id: "b", text: "x" }, { id: "c", text: "y" }, { id: "d", text: "z" }] },
    answerSpecification: { accepted: ["a"] },
    speechDefinitionReferences: {},
  };
}

let fake: FakeAdminApi;
let jobs: number;
beforeEach(() => {
  window.localStorage.clear();
  fake = new FakeAdminApi();
  jobs = 0;
});
afterEach(cleanup);

const newJobId = () => `00000000-0000-4000-8000-${String(++jobs).padStart(12, "0")}`;

/** Renders the section for Year 4 with only the first `keep` topics ticked. */
function open(keep: number) {
  render(<BulkDraft api={fake.api} newJobId={newJobId} pollMs={1} />);
  fireEvent.change(screen.getByLabelText("Whole year to draft"), { target: { value: "9" } });
  fireEvent.change(screen.getByLabelText("Questions per topic"), { target: { value: "2" } });
  const boxes = within(screen.getByRole("region", { name: "Draft a whole year" })).getAllByRole("checkbox");
  boxes.slice(keep).forEach((box) => fireEvent.click(box));
  return boxes.slice(0, keep).map((box) => box.closest("label")!.textContent!.trim());
}

const year4 = TOPICS.filter((t) => t.ages.includes(9));

describe("Draft a whole year (YG3)", () => {
  // Every year's topics, rendered at once: about 1 s here, over 5 s on a busy CI runner (AS4's run), so a longer timeout.
  it("All years lists every year's topics, and drafts a topic of two years once for each", { timeout: 30_000 }, async () => {
    render(<BulkDraft api={fake.api} newJobId={newJobId} pollMs={1} />);
    fireEvent.change(screen.getByLabelText("Whole year to draft"), { target: { value: "all" } });
    const all = pairsFor("all");
    expect(new Set(all.map((p) => p.band))).toEqual(new Set([5, 6, 7, 8, 9, 10, 11]));
    const sound = all.filter((p) => needsSound(p.topic)).length;
    expect(screen.getByText(`Topics: ${all.length - sound} of ${all.length} ticked`)).toBeTruthy();
    // Keep only the Year 3-4 spelling topic that both years share.
    const region = screen.getByRole("region", { name: "Draft a whole year" });
    for (const box of within(region).getAllByRole("checkbox")) if ((box as HTMLInputElement).checked) fireEvent.click(box);
    const shared = within(region).getAllByRole("checkbox", { name: /^Suffixes doubling/u });
    expect(shared).toHaveLength(2);
    shared.forEach((box) => fireEvent.click(box));
    fake.nextDraftScripts.push([{ state: "READY", drafts: [], rejected: [] }], [{ state: "READY", drafts: [], rejected: [] }]);
    fireEvent.click(screen.getByRole("button", { name: /^Draft 6 questions for all years/u }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("2 of 2 topics done"));
    const starts = fake.callsNamed("startDraftJob").map((c) => c.args[0] as { topicId: string; band: number });
    expect(starts.map((s) => [s.topicId, s.band])).toEqual([["spelling-suffixes-doubling", 8], ["spelling-suffixes-doubling", 9]]);
  });

  it("offers Reception to Year 6, with topics that need a sound left unticked", () => {
    render(<BulkDraft api={fake.api} />);
    const years = within(screen.getByLabelText("Whole year to draft")).getAllByRole("option").map((o) => o.textContent);
    expect(years).toEqual(["All years (Reception to Year 6)", "Reception", "Year 1", "Year 2", "Year 3", "Year 4", "Year 5", "Year 6"]);
    fireEvent.change(screen.getByLabelText("Whole year to draft"), { target: { value: "5" } });
    const reception = TOPICS.filter((t) => t.ages.includes(5));
    const sound = reception.filter(needsSound);
    expect(sound.length).toBeGreaterThan(0);
    expect(screen.getByText(`Topics: ${reception.length - sound.length} of ${reception.length} ticked`)).toBeTruthy();
    expect(screen.getAllByText(/needs a sound clip/u)).toHaveLength(sound.length);
  });

  it("uses multiple choice unless the topic is only for typed answers", () => {
    expect(year4.every((t) => bestType(t) === "MULTIPLE_CHOICE" || !t.types.includes("MC"))).toBe(true);
  });

  it("drafts every ticked topic, two at a time, and saves every draft with its own ID", async () => {
    const [first, second, third] = year4;
    fake.nextDraftScripts.push(
      [{ state: "DRAFTING" }, { state: "READY", drafts: [draft(first!.topicId, 1), draft(first!.topicId, 2)], rejected: [] }],
      [{ state: "READY", drafts: [draft(second!.topicId, 1)], rejected: [{ index: 1, title: "bad", problems: ["x:y"] }] }],
      [{ state: "FAILED", error: "declined", message: "The AI declined." }],
    );
    open(3);
    fireEvent.click(screen.getByRole("button", { name: /^Draft 6 questions for Year 4/u }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("2 of 3 topics done, 3 drafts saved"));
    const starts = fake.callsNamed("startDraftJob").map((c) => c.args[0] as { topicId: string; band: number; count: number });
    expect(starts.map((s) => [s.topicId, s.band, s.count])).toEqual([first, second, third].map((t) => [t!.topicId, 9, 2]));
    const ids = fake.callsNamed("saveActivity").map((c) => c.args[0] as string);
    expect(new Set(ids).size).toBe(3);
    expect(screen.getByText(/1 failed the checks/u)).toBeTruthy();
    expect(screen.getByText(/failed: The AI declined/u)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Review and publish them" })).toBeTruthy();
  });

  it("stops at the daily limit and resumes later, even after a reload", async () => {
    let refuse = true;
    const start = fake.api.startDraftJob;
    fake.api.startDraftJob = async (body) => {
      if (refuse && body.topicId === year4[1]!.topicId) throw new ApiError(429, "PICTURE_CAP_REACHED", [], { period: "day" });
      return start(body);
    };
    fake.nextDraftScripts.push([{ state: "READY", drafts: [draft(year4[0]!.topicId, 1)], rejected: [] }]);
    open(2);
    fireEvent.click(screen.getByRole("button", { name: /^Draft 4 questions/u }));
    expect((await screen.findByRole("alert")).textContent).toContain("daily drawing limit");
    await waitFor(() => expect(screen.getByRole("button", { name: "Resume" })).toBeTruthy());
    cleanup(); // a reload: the run comes back from this browser's storage
    refuse = false;
    fake.nextDraftScripts.push([{ state: "READY", drafts: [draft(year4[1]!.topicId, 1)], rejected: [] }]);
    render(<BulkDraft api={fake.api} newJobId={newJobId} pollMs={1} />);
    fireEvent.click(screen.getByRole("button", { name: "Resume" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("2 of 2 topics done, 2 drafts saved"));
    expect(fake.callsNamed("saveActivity")).toHaveLength(2); // the first topic's draft was not saved twice
  });
});
