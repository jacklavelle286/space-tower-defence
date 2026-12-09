// @vitest-environment jsdom
// Home (UX2, ADR-0063): each card's number is the number on the page it links to. The pages count with the same
// functions (home/needs.ts); these tests render Home and then each page on the same fake API and compare.
import { bandName } from "@scd/shared";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Definition } from "../api";
import { FakeAdminApi } from "../testing/fakeApi";
import { PicturesPage } from "../pages/PicturesPage";
import { PublishDrafts } from "../pages/PublishDrafts";
import { SpeechPage } from "../pages/SpeechPage";
import { HomePage } from "./HomePage";

function question(activityId: string, text: string, withQuestion = true): Definition {
  const definition: Record<string, unknown> = {
    schemaVersion: 1,
    activityId,
    title: `Title of ${activityId}`,
    subject: "maths",
    topicId: "maths-add-within10",
    minAge: 5,
    maxAge: 5,
    rewardCategory: "BOTH",
    interactionType: "MULTIPLE_CHOICE",
    authoringMode: "FIXED",
    audioRequirement: "NONE",
    prompt: { text },
    visualAssetReferences: [],
    activityPayload: { optionStyle: "NUMERAL", options: [{ id: "a", text: "1" }, { id: "b", text: "2" }] },
    answerSpecification: { accepted: ["b"] },
    speechDefinitionReferences: {},
  };
  if (!withQuestion) delete definition.activityPayload;
  return definition as Definition;
}

let fake: FakeAdminApi;
beforeEach(() => {
  fake = new FakeAdminApi();
  fake.activities.clear();
  fake.seed(question("ma-0101", "What is 1 + 1?"));
  fake.seed(question("ma-0102", "What is 2 + 1?"));
  fake.seed(question("ma-0103", "Not filled in", false), 0);
  fake.seed(question("ma-0104", "Published one"), 1, "20261101T120000Z");
  fake.seedPicture("moon", "DRAFT");
  fake.seedPicture("sun", "DRAFT");
  fake.seedPicture("rocket", "APPROVED");
});
afterEach(cleanup);

async function card(title: string): Promise<HTMLElement> {
  const heading = await screen.findByRole("heading", { level: 3, name: title });
  const item = heading.closest("li");
  if (item === null) throw new Error(`${title} is a card`);
  return item;
}

describe("Home: What needs you", () => {
  it("counts the drafts Review and publish shows, including those with no question written yet", async () => {
    render(<HomePage api={fake.api} />);
    const questions = await card("Questions to publish");
    expect(await within(questions).findByText("3 draft questions")).toBeTruthy();
    expect(questions.className).toContain("waiting");
    cleanup();
    render(<PublishDrafts api={fake.api} />);
    expect(await screen.findByText(/3 draft questions not published yet: 2 below, and 1 with no question written yet/u)).toBeTruthy();
  });

  it("counts the pictures the library shows under Drafts, which its link opens", async () => {
    render(<HomePage api={fake.api} />);
    const pictures = await card("Pictures to approve");
    expect(await within(pictures).findByText("2 pictures")).toBeTruthy();
    expect(within(pictures).getByRole("link").getAttribute("href")).toBe("#pictures/library/drafts");
    cleanup();
    render(<PicturesPage api={fake.api} tab="library" showDrafts />);
    const show = await screen.findByLabelText<HTMLSelectElement>("Show");
    expect(show.value).toBe("DRAFT");
    expect(screen.getAllByText(/^Draft ·/u)).toHaveLength(2);
  });

  it("counts the clips the listening queue plays", async () => {
    render(<HomePage api={fake.api} />);
    const speech = await card("Speech to listen to");
    expect(await within(speech).findByText("1 clip")).toBeTruthy();
    cleanup();
    render(<SpeechPage api={fake.api} initial={null} />);
    expect(await screen.findByRole("button", { name: "Listening queue (1 draft)" })).toBeTruthy();
  });

  it("names each school year that is not ready with Question bank's word for it", async () => {
    render(<HomePage api={fake.api} />);
    const bank = await card("Question bank");
    expect(await within(bank).findByText("2 school years need more questions:")).toBeTruthy();
    expect(within(bank).getAllByRole("listitem").map((li) => li.textContent)).toEqual([`${bandName(5)}: Starter rules`, `${bandName(7)}: Blocked`]);
  });

  it("says plainly when nothing is waiting, and does not mark the card", async () => {
    fake.activities.clear();
    render(<HomePage api={fake.api} />);
    const questions = await card("Questions to publish");
    expect(await within(questions).findByText("No draft questions are waiting.")).toBeTruthy();
    expect(questions.className).not.toContain("waiting");
  });
});
