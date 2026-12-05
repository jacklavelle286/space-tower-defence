// @vitest-environment jsdom
// Review and publish drafts (YG3, owner 2026-12-05): every unpublished draft with a question listed and ticked, the
// year filter, unticking, the one "I have checked these" tick, validate then publish for each ticked draft, and a
// draft that fails validation reported and left unpublished.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Definition } from "../api";
import { FakeAdminApi } from "../testing/fakeApi";
import { PublishDrafts } from "./PublishDrafts";

function question(activityId: string, band: number, text: string): Definition {
  return {
    schemaVersion: 1,
    activityId,
    title: `Title of ${activityId}`,
    subject: "maths",
    topicId: band === 9 ? "maths-times-tables-to12" : "maths-add-within10",
    minAge: band,
    maxAge: band,
    rewardCategory: "BOTH",
    interactionType: "MULTIPLE_CHOICE",
    authoringMode: "FIXED",
    audioRequirement: "NONE",
    prompt: { text },
    visualAssetReferences: [],
    activityPayload: { optionStyle: "NUMERAL", options: [{ id: "a", text: "1" }, { id: "b", text: "2" }, { id: "c", text: "3" }, { id: "d", text: "4" }] },
    answerSpecification: { accepted: ["b"] },
    speechDefinitionReferences: {},
  };
}

let fake: FakeAdminApi;
beforeEach(() => {
  fake = new FakeAdminApi();
  fake.activities.clear();
  fake.seed(question("ma-0101", 9, "What is 7 × 8?"), 2);
  fake.seed(question("ma-0102", 9, "What is 6 × 9?"), 1);
  fake.seed(question("ma-0103", 5, "What is 1 + 1?"), 1);
  fake.seed({ ...question("ma-0104", 9, "Published one"), }, 1, "20261101T120000Z");
  const blank = question("ma-0105", 9, "Not filled in");
  delete (blank as Record<string, unknown>).activityPayload;
  fake.seed(blank, 0);
});
afterEach(cleanup);

async function open() {
  render(<PublishDrafts api={fake.api} />);
  await screen.findByText("What is 7 × 8?");
}

describe("Review and publish drafts (YG3)", () => {
  it("lists every unpublished draft with a question, ticked, by year", async () => {
    await open();
    expect(screen.queryByText("Published one")).toBeNull();
    expect(screen.queryByText("Not filled in")).toBeNull();
    expect(screen.getByRole("button", { name: "Validate and publish 3" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("School year"), { target: { value: "9" } });
    expect(screen.queryByText("What is 1 + 1?")).toBeNull();
    expect(screen.getByRole("button", { name: "Validate and publish 2" })).toBeTruthy();
  });

  it("publishes only the ticked drafts, after the one confirming tick", async () => {
    await open();
    fireEvent.click(screen.getByRole("checkbox", { name: /ma-0102/u }));
    const go = screen.getByRole("button", { name: "Validate and publish 2" }) as HTMLButtonElement;
    expect(go.disabled).toBe(true); // nothing goes out until the owner says they have checked
    fireEvent.click(screen.getByRole("checkbox", { name: /I have read the 2 ticked questions/u }));
    fireEvent.click(go);
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("2 published"));
    expect(fake.callsNamed("publish").map((c) => c.args[0]).sort()).toEqual(["ma-0101", "ma-0103"]);
    const [, body] = fake.callsNamed("publish")[0]!.args as [string, { draftRevision: number; review: { previewSolvedDraftRevision: number } }];
    expect(body.review.previewSolvedDraftRevision).toBe(body.draftRevision);
    expect(screen.getAllByText(/Published v1/u)).toHaveLength(2);
  });

  it("a draft that fails validation is reported and not published", async () => {
    const validate = fake.api.validate;
    fake.api.validate = async (id, revision) => {
      const result = await validate(id, revision);
      return id === "ma-0103" ? { ...result, valid: false, problems: [{ field: "prompt.text", rule: "length" }] } : result;
    };
    await open();
    fireEvent.click(screen.getByRole("checkbox", { name: /I have read the 3 ticked questions/u }));
    fireEvent.click(screen.getByRole("button", { name: "Validate and publish 3" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("2 published, 1 not published"));
    expect(screen.getByText("Not valid: prompt.text: length")).toBeTruthy();
    expect(fake.callsNamed("publish").map((c) => c.args[0])).not.toContain("ma-0103");
  });
});
