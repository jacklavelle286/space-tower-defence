// @vitest-environment jsdom
// P13 Settings (Phase 55, D4 P13, F §12.5): a reset is confirmed by typing the word shown, sends confirm = type, needs a
// connection and (for the partial resets) an empty queue; the whole-profile reset warns about unsent progress.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Settings } from "./Settings";

afterEach(cleanup);

function setUp(pending = 0, testerCode?: string) {
  const postReset = vi.fn(async (body: { type: string }) => ({ kind: "ok" as const, status: 200, body: { type: body.type, completedAt: "x" } }));
  const onReset = vi.fn();
  const queue = { getSnapshot: () => ({ pending }), subscribe: () => () => {} } as never;
  render(<Settings api={{ postReset } as never} queue={queue} onBack={() => {}} onReset={onReset} {...(testerCode !== undefined ? { testerCode } : {})} />);
  openGrownUps();
  return { postReset, onReset };
}

const GROWN_UPS = /^For grown-ups/u;

/** UX5: holds "For grown-ups" for its 3 seconds (fake timers, the page's clock included). */
function openGrownUps(holdMs = 3000): void {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "performance", "Date"] });
  try {
    const button = screen.getByRole("button", { name: GROWN_UPS });
    fireEvent.pointerDown(button);
    act(() => vi.advanceTimersByTime(holdMs + 100));
    fireEvent.pointerUp(button);
  } finally {
    vi.useRealTimers();
  }
}

describe("About me (UX7)", () => {
  it("shows the child's picture, name and school year first, and says where the year is changed", () => {
    const queue = { getSnapshot: () => ({ pending: 0 }), subscribe: () => () => {} } as never;
    render(<Settings api={{ postReset: vi.fn() } as never} queue={queue} onReset={() => {}} me={{ nickname: "Star", avatarId: "avatar-01", schoolYear: 1 }} />);
    const about = screen.getByRole("region", { name: "About me" });
    expect(about.querySelector("img")?.getAttribute("src")).toBe("/assets/ui/avatar-01.png");
    expect(about.textContent).toContain("Star");
    expect(about.textContent).toContain("School year: Year 1");
    expect(about.textContent).toContain("Change your school year on Home.");
    expect(screen.getAllByRole("heading", { level: 2 })[0]?.textContent).toBe("About me");
  });
});

describe("For grown-ups behind a 3-second hold (UX5)", () => {
  function bare() {
    const queue = { getSnapshot: () => ({ pending: 0 }), subscribe: () => () => {} } as never;
    render(<Settings api={{ postReset: vi.fn() } as never} queue={queue} onReset={() => {}} testerCode="00000000-0000-4000-8000-000000000001" />);
  }

  it("the resets and the tester code are not on the page until the hold", () => {
    bare();
    expect(screen.queryByRole("button", { name: "Clear planets and badges" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Testing new levels" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Home" })).toBeNull(); // the top bar's Home is used
  });

  it("a click, Enter, or a hold under 3 seconds opens nothing", () => {
    bare();
    const button = screen.getByRole("button", { name: GROWN_UPS });
    act(() => button.click());
    fireEvent.keyDown(button, { key: "Enter" });
    fireEvent.keyUp(button, { key: "Enter" });
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance", "Date"] });
    try {
      fireEvent.pointerDown(button);
      act(() => vi.advanceTimersByTime(2800));
      fireEvent.pointerUp(button);
      act(() => vi.advanceTimersByTime(1000));
    } finally {
      vi.useRealTimers();
    }
    expect(screen.queryByRole("button", { name: "Clear planets and badges" })).toBeNull();
  });

  it("held 3 seconds (by Space too) it opens, with the focus on its heading", () => {
    bare();
    const button = screen.getByRole("button", { name: GROWN_UPS });
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance", "Date"] });
    try {
      fireEvent.keyDown(button, { key: " " });
      for (let i = 0; i < 10; i += 1) fireEvent.keyDown(button, { key: " " }); // a held key repeats
      act(() => vi.advanceTimersByTime(3100));
    } finally {
      vi.useRealTimers();
    }
    expect(screen.getByRole("button", { name: "Clear planets and badges" })).toBeTruthy();
    expect(document.activeElement?.id).toBe("grown-ups-heading");
    act(() => screen.getByRole("button", { name: "Hide the grown-ups' settings" }).click());
    expect(screen.queryByRole("button", { name: "Clear planets and badges" })).toBeNull();
  });
});

describe("Settings resets (Phase 55)", () => {
  it("the confirm button works only after typing the word, then sends confirm = type", async () => {
    const { postReset, onReset } = setUp();
    act(() => screen.getByRole("button", { name: "Clear planets and badges" }).click());
    expect(screen.getByText("This clears your best waves and badges.")).toBeTruthy();
    expect(screen.getByText("Your saved games stay, and you can earn badges again.")).toBeTruthy();
    const confirm = screen.getAllByRole("button", { name: "Clear planets and badges" }).at(-1)!;
    expect(confirm).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "badge" } });
    expect(confirm).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Badges" } });
    await act(async () => confirm.click());
    expect(postReset).toHaveBeenCalledWith({ type: "CAMPAIGN_PROGRESS", confirm: "CAMPAIGN_PROGRESS" });
    expect(onReset).toHaveBeenCalledWith("CAMPAIGN_PROGRESS");
    expect(screen.getByRole("status").textContent).toBe("Done.");
  });

  it("shows the tester code the level designer adds to its testers (Gate M, LD7)", () => {
    setUp(0, "a6c2b2b4-7051-70ef-b1e8-739ac38dd0cb");
    expect(screen.getByRole("heading", { name: "Testing new levels" })).toBeTruthy();
    expect(screen.getByText("a6c2b2b4-7051-70ef-b1e8-739ac38dd0cb")).toBeTruthy();
  });

  it("a partial reset waits until everything is saved; the whole profile warns and may go ahead", () => {
    setUp(2);
    act(() => screen.getByRole("button", { name: "Clear learning stars" }).click());
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "stars" } });
    expect(screen.getByText("Wait until everything is saved to the cloud.")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Clear learning stars" }).at(-1)).toHaveProperty("disabled", true);
    act(() => screen.getByRole("button", { name: "Keep everything" }).click());
    act(() => screen.getByRole("button", { name: "Start my profile again" }).click());
    expect(screen.getByText("Some progress on this laptop hasn't saved yet and will be lost.")).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "delete" } });
    expect(screen.getAllByRole("button", { name: "Start my profile again" }).at(-1)).toHaveProperty("disabled", false);
  });
});
