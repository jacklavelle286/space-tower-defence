// @vitest-environment jsdom
// MG7: PUNCTUATE in the learning panel, mouse only and keyboard only: choose a gap, choose a mark; a word that already
// ends in a mark has no gap; the answer stays after a wrong try; resume and "The answer was" show the punctuated sentence.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { punctuatedText, restoreAnswer, toPanelActivity, type PunctuateActivity } from "./activity";
import { PANEL_COPY as COPY } from "./copy";
import { press, tab } from "./keyboardTesting";
import { LearningPanel, keysLine, type CheckResult, type PanelAttempt, type PanelStatus } from "./LearningPanel";

afterEach(cleanup);

const LIST: PunctuateActivity = {
  audioRequired: false,
  reward: { credits: 30 },
  interactionType: "PUNCTUATE",
  slotId: "N-006",
  prompt: "Put in the missing marks.",
  words: ["We", "packed", "eggs", "milk", "and", "bread"],
  marks: ["stop", "comma", "question"],
  accepted: ["3=comma;6=stop"],
};

const FRONTED: PunctuateActivity = {
  ...LIST,
  slotId: "N-007",
  prompt: "Where does the comma go?",
  words: ["Later", "that", "day", "we", "landed."],
  marks: ["comma", "stop"],
  accepted: ["3=comma"],
};

function Harness({ activity, initial = [], onCheckSpy }: { activity: PunctuateActivity; initial?: PanelAttempt[]; onCheckSpy?: (answer: string) => void }) {
  const [attempts, setAttempts] = useState<PanelAttempt[]>(initial);
  const status: PanelStatus = attempts.some((a) => a.correct) ? "SUCCEEDED" : attempts.length >= 3 ? "FAILED" : "UNRESOLVED";
  return (
    <LearningPanel
      activity={activity}
      attempts={attempts}
      status={status}
      onCheck={async (answer): Promise<CheckResult> => {
        onCheckSpy?.(answer);
        setAttempts((a) => [...a, { answer, correct: activity.accepted.includes(answer) }]);
        return { kind: "recorded" };
      }}
      onContinue={() => undefined}
    />
  );
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const gaps = () => within(screen.getByRole("group", { name: COPY.sentenceLabel })).getAllByRole("button");
const focused = () => (document.activeElement as HTMLElement | null)?.getAttribute("aria-label") ?? document.activeElement?.textContent;
async function clickCheck() {
  await act(async () => fireEvent.click(button(COPY.check)));
}

describe("PUNCTUATE", () => {
  it("shows the words, a gap after each one, and the marks offered", () => {
    render(<Harness activity={LIST} />);
    expect(gaps().map((g) => g.getAttribute("aria-label"))).toEqual(LIST.words.map((w) => COPY.gap(w, null)));
    expect(within(screen.getByRole("group", { name: COPY.marksLabel })).getAllByRole("button").map((b) => b.textContent)).toEqual([".", ",", "?", COPY.takeOut]);
    expect(screen.getByText(keysLine({ ...LIST, accepted: [] }))).toBeTruthy();
  });

  it("a word that already ends in a mark has no gap", () => {
    render(<Harness activity={FRONTED} />);
    expect(gaps()).toHaveLength(4);
    expect(screen.getByText("landed.")).toBeTruthy();
  });

  it("mouse only: tap a gap, tap a mark; the same mark again takes it out; a wrong answer stays; Check sends n=mark", async () => {
    const spy = vi.fn();
    render(<Harness activity={LIST} onCheckSpy={spy} />);
    await clickCheck();
    expect(spy).not.toHaveBeenCalled();
    expect(screen.getByText(COPY.punctuateFirst)).toBeTruthy();
    fireEvent.click(button(COPY.gap("eggs", null)));
    fireEvent.click(button(COPY.putMark("comma")));
    expect(button(COPY.gap("eggs", "comma"))).toBeTruthy();
    expect(screen.getByText(COPY.markPlaced("comma", "eggs"))).toBeTruthy();
    fireEvent.click(button(COPY.gap("bread", null)));
    fireEvent.click(button(COPY.putMark("question mark")));
    fireEvent.click(button(COPY.putMark("question mark"))); // the same mark again takes it out
    expect(button(COPY.gap("bread", null))).toBeTruthy();
    fireEvent.click(button(COPY.putMark("question mark")));
    await clickCheck();
    expect(spy).toHaveBeenLastCalledWith("3=comma;6=question");
    expect(screen.getByText(COPY.notQuite)).toBeTruthy();
    expect(button(COPY.gap("bread", "question mark"))).toBeTruthy(); // it stays
    fireEvent.click(button(COPY.putMark("full stop")));
    await clickCheck();
    expect(spy).toHaveBeenLastCalledWith("3=comma;6=stop");
    expect(screen.getByText(COPY.correct)).toBeTruthy();
  });

  it("keyboard only: one tab stop for the gaps; arrows move; typed marks go in; Backspace takes out; Enter goes to the marks", async () => {
    const spy = vi.fn();
    render(<Harness activity={LIST} onCheckSpy={spy} />);
    let el = tab();
    while (!el.className.includes("lp-gap")) el = tab();
    expect(focused()).toBe(COPY.gap("We", null));
    press("ArrowRight");
    press("ArrowRight");
    expect(focused()).toBe(COPY.gap("eggs", null));
    press(",");
    expect(focused()).toBe(COPY.gap("eggs", "comma"));
    press("!"); // not offered here
    expect(screen.getByText(COPY.markNotHere("exclamation mark"))).toBeTruthy();
    press("End");
    press("?");
    press("Backspace");
    expect(focused()).toBe(COPY.gap("bread", null));
    press("Enter"); // to the marks
    expect(focused()).toBe(COPY.putMark("full stop"));
    press("Enter"); // puts it in and comes back to the gap
    expect(focused()).toBe(COPY.gap("bread", "full stop"));
    // Tab leaves the gaps in one step: the marks come next.
    expect(tab().getAttribute("aria-label")).toBe(COPY.putMark("full stop"));
    let next = tab();
    while (next.textContent !== COPY.check) next = tab();
    await act(async () => press("Enter"));
    expect(spy).toHaveBeenLastCalledWith("3=comma;6=stop");
  });

  it("resume: the last wrong try comes back in the gaps", () => {
    render(<Harness activity={LIST} initial={[{ answer: "3=comma;6=question", correct: false }]} />);
    expect(button(COPY.gap("eggs", "comma"))).toBeTruthy();
    expect(button(COPY.gap("bread", "question mark"))).toBeTruthy();
  });

  it("after three wrong tries the punctuated sentence is the answer, and the gaps show it", () => {
    render(
      <Harness
        activity={LIST}
        initial={[
          { answer: "6=stop", correct: false },
          { answer: "3=comma", correct: false },
          { answer: "3=comma;6=question", correct: false },
        ]}
      />,
    );
    expect(document.querySelector(".lp-answer")?.textContent).toBe("We packed eggs, milk and bread.");
    expect(button(COPY.gap("bread", "full stop"))).toBeTruthy();
  });
});

describe("PUNCTUATE parsing", () => {
  const source = (payload: unknown) => ({ slotId: "N-001", interactionType: "PUNCTUATE", activityPayload: payload, answerSpecification: { accepted: ["1=stop"] }, audioRequired: false, reward: { credits: 30 } });
  const resolve = () => null;

  it("reads words and marks", () => {
    expect(toPanelActivity(source({ words: ["Go", "now"], marks: ["stop", "exclaim"] }), resolve)).toMatchObject({ interactionType: "PUNCTUATE", words: ["Go", "now"], marks: ["stop", "exclaim"] });
  });

  it.each([
    ["one word", { words: ["Go"], marks: ["stop", "exclaim"] }],
    ["no gap", { words: ["Go.", "now!"], marks: ["stop", "exclaim"] }],
    ["one mark", { words: ["Go", "now"], marks: ["stop"] }],
    ["an unknown mark", { words: ["Go", "now"], marks: ["stop", "colon"] }],
    ["a mark twice", { words: ["Go", "now"], marks: ["stop", "stop"] }],
    ["an empty word", { words: ["Go", ""], marks: ["stop", "exclaim"] }],
  ])("refuses %s", (_name, payload) => {
    expect(toPanelActivity(source(payload), resolve)).toBeNull();
  });

  it("restores only answers it would write itself", () => {
    expect(restoreAnswer(LIST, "3=comma;6=stop")).toEqual([null, null, "comma", null, null, "stop"]);
    expect(restoreAnswer(LIST, "6=stop;3=comma")).toBeNull();
    expect(restoreAnswer(FRONTED, "5=stop")).toBeNull();
  });

  it("writes the sentence with its marks", () => {
    expect(punctuatedText(FRONTED.words, "3=comma")).toBe("Later that day, we landed.");
    expect(punctuatedText(["where", "is", "it"], "3=question")).toBe("where is it?");
  });
});
